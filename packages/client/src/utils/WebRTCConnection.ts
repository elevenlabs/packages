import {
  BaseConnection,
  type SessionConfig,
  type FormatConfig,
  parseFormat,
} from "./BaseConnection.js";
import { isJsonObject } from "./assert.js";
import { extractApiErrorMessage } from "./errors.js";
import { sourceInfo } from "../sourceInfo.js";
import { isValidSocketEvent, type OutgoingSocketEvent } from "./events.js";
import {
  Room,
  RoomEvent,
  Track,
  ConnectionState,
  DisconnectReason,
  createLocalAudioTrack,
} from "livekit-client";
import type {
  LocalAudioTrack,
  RemoteAudioTrack,
  Participant,
  TrackPublication,
  RemoteParticipant,
} from "livekit-client";
import {
  constructOverrides,
  CONVERSATION_INITIATION_CLIENT_DATA_TYPE,
} from "./overrides.js";
import { arrayBufferToBase64 } from "./audio.js";
import type { InputController, InputDeviceConfig } from "../InputController.js";
import type {
  OutputController,
  OutputDeviceConfig,
} from "../OutputController.js";
import { type VolumeProvider, NO_VOLUME } from "./volumeProvider.js";
import {
  createAudioAdapter,
  type WebRTCAudioAdapter,
} from "../WebRTCAudioAdapter.js";
import type { AudioWorkletConfig } from "../BaseConversation.js";

const DEFAULT_LIVEKIT_WS_URL = "wss://livekit.rtc.elevenlabs.io";
const HTTPS_API_ORIGIN = "https://api.elevenlabs.io";
const AUDIO_VOLUME_THRESHOLD = 0.01;

function dispatchTrackEvent(
  stream: MediaStream,
  type: "addtrack" | "removetrack",
  track: MediaStreamTrack
) {
  // Not in the cross-platform globals: guard for platforms without them
  const { MediaStreamTrackEvent } = globalThis as {
    MediaStreamTrackEvent?: new (
      type: string,
      init: { track: MediaStreamTrack }
    ) => unknown;
  };
  const target = stream as { dispatchEvent?: (event: unknown) => boolean };
  if (!MediaStreamTrackEvent || typeof target.dispatchEvent !== "function") {
    return;
  }
  target.dispatchEvent(new MediaStreamTrackEvent(type, { track }));
}

// The server names the avatar in the room metadata before the avatar joins.
function isAvatar(room: Room, participant: Participant): boolean {
  try {
    const metadata: unknown = JSON.parse(room.metadata ?? "null");
    return (
      isJsonObject(metadata) &&
      isJsonObject(metadata.avatar) &&
      metadata.avatar.participant_identity === participant.identity
    );
  } catch {
    return false;
  }
}

// Reasons LiveKit gives when the room was closed on purpose. Any other reason,
// or none, means the connection failed.
const DELIBERATE_DISCONNECT_REASONS: ReadonlySet<DisconnectReason | undefined> =
  new Set([
    DisconnectReason.CLIENT_INITIATED,
    DisconnectReason.PARTICIPANT_REMOVED,
    DisconnectReason.ROOM_DELETED,
    DisconnectReason.ROOM_CLOSED,
  ]);

// Convert WSS origin to HTTPS for API calls
function convertWssToHttps(origin: string): string {
  return origin.replace(/^wss:\/\//, "https://");
}

export type WebRTCConnectionConfig = SessionConfig &
  Pick<AudioWorkletConfig, "workletPaths"> &
  InputDeviceConfig & {
    onDebug?: (info: unknown) => void;
  };

/** @deprecated Use {@link WebRTCConnectionConfig} instead. */
export type ConnectionConfig = WebRTCConnectionConfig;

const AGENT_JOIN_TIMEOUT_MS = 30_000;

const isAgent = ({ identity }: Pick<RemoteParticipant, "identity">) =>
  identity.includes("agent");

function waitForAgent(room: Room, timeoutMs = AGENT_JOIN_TIMEOUT_MS) {
  return new Promise<void>((resolve, reject) => {
    if (room.state === ConnectionState.Disconnected) {
      reject(new Error("Disconnected while waiting for agent to join"));
      return;
    }
    if ([...room.remoteParticipants.values()].some(isAgent)) {
      resolve();
      return;
    }

    const cleanup = () => {
      clearTimeout(timeoutId);
      room.off(RoomEvent.ParticipantConnected, onParticipantConnected);
      room.off(RoomEvent.Disconnected, onDisconnected);
    };
    const onParticipantConnected = (participant: RemoteParticipant) => {
      if (isAgent(participant)) {
        cleanup();
        resolve();
      }
    };
    const onDisconnected = () => {
      cleanup();
      reject(new Error("Disconnected while waiting for agent to join"));
    };
    const timeoutId = setTimeout(() => {
      cleanup();
      reject(new Error("Timeout waiting for agent to join the room"));
    }, timeoutMs);

    room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
    room.on(RoomEvent.Disconnected, onDisconnected);
  });
}

export class WebRTCConnection extends BaseConnection {
  public conversationId: string;
  public readonly inputFormat: FormatConfig;
  public readonly outputFormat: FormatConfig;

  private room: Room;
  private isConnected = false;
  private audioEventId = 1;
  private outputDeviceId: string | null = null;

  private audioAdapter: WebRTCAudioAdapter | null;
  private workletPaths: AudioWorkletConfig["workletPaths"];

  private inputAnalyser: unknown = undefined;
  private inputVolumeProvider: VolumeProvider = NO_VOLUME;

  private outputAnalyser: unknown = undefined;
  private outputVolumeProvider: VolumeProvider = NO_VOLUME;

  private agentAudioTrack: RemoteAudioTrack | null = null;
  private avatarAudioTrack: RemoteAudioTrack | null = null;
  // Created on the first output.getMediaStream() call and kept for the whole
  // session. It holds a clone of the track of whoever is speaking (agent or
  // avatar), so the clone can be stopped without touching LiveKit's track.
  private outputMediaStream: MediaStream | null = null;
  private outputStreamTrack: {
    source: MediaStreamTrack;
    clone: MediaStreamTrack;
  } | null = null;
  private capturedTrack: RemoteAudioTrack | null = null;
  private voice: "agent" | "avatar" = "agent";
  private avatarVideoTrack: MediaStreamTrack | null = null;
  private readonly avatarVideoTrackListeners = new Set<
    (track: MediaStreamTrack | null) => void
  >();

  // InputController state
  private _isMuted = false;

  // InputController interface exposed as a property
  public readonly input: InputController = {
    close: async () => {
      // Close only microphone tracks, not the entire connection
      if (this.isConnected) {
        try {
          this.room.localParticipant.audioTrackPublications.forEach(
            publication => {
              if (publication.track) {
                publication.track.stop();
              }
            }
          );
        } catch (error) {
          console.warn("Error stopping local tracks:", error);
        }
      }
    },
    setDevice: async (config?: Partial<FormatConfig> & InputDeviceConfig) => {
      // WebRTC only supports changing inputDeviceId
      // sampleRate, format, and preferHeadphonesForIosDevices are not supported
      if (
        config?.sampleRate !== undefined ||
        config?.format !== undefined ||
        config?.preferHeadphonesForIosDevices !== undefined
      ) {
        throw new Error(
          "WebRTC input device does not support sampleRate, format, or preferHeadphonesForIosDevices options"
        );
      }

      const inputDeviceId = config?.inputDeviceId;
      if (!inputDeviceId) {
        // No device ID specified - this is a no-op for WebRTC
        // The default device is already being used
        return;
      }
      await this.setAudioInputDevice(inputDeviceId);
    },
    setMuted: async (isMuted: boolean) => {
      if (!this.isConnected || !this.room.localParticipant) {
        console.warn(
          "Cannot set microphone muted: room not connected or no local participant"
        );
        return;
      }

      // Set immediately so volume/frequency indicators reflect the muted
      // state even if the underlying track operation fails (e.g. on RN).
      this._isMuted = isMuted;

      // Get the microphone track publication
      const micTrackPublication =
        this.room.localParticipant.getTrackPublication(Track.Source.Microphone);

      if (micTrackPublication?.track) {
        try {
          // Use LiveKit's built-in track muting
          if (isMuted) {
            await micTrackPublication.track.mute();
          } else {
            await micTrackPublication.track.unmute();
          }
        } catch (_error) {
          // If track muting fails, fall back to participant-level control
          await this.room.localParticipant.setMicrophoneEnabled(!isMuted);
        }
      } else {
        // No track found, use participant-level control directly
        await this.room.localParticipant.setMicrophoneEnabled(!isMuted);
      }

      // After unmuting, reconnect the input analyser because LiveKit may
      // have replaced the underlying MediaStreamTrack during mute/unmute.
      if (!isMuted) {
        const track = this.room.localParticipant.getTrackPublication(
          Track.Source.Microphone
        )?.track;
        if (track) {
          this.setupInputAnalyser(track.mediaStreamTrack);
        }
      }
    },
    isMuted: () => this._isMuted,
    getAnalyser: () =>
      this.inputAnalyser as ReturnType<InputController["getAnalyser"]>,
    getVolume: () => {
      if (this._isMuted) return 0;
      return this.inputVolumeProvider.getVolume();
    },
    getByteFrequencyData: (buffer: Uint8Array<ArrayBuffer>) => {
      if (this._isMuted) {
        buffer.fill(0);
        return;
      }
      this.inputVolumeProvider.getByteFrequencyData(buffer);
    },
  };

  // OutputController interface exposed as a property
  public readonly output: OutputController = {
    close: async () => {
      // No-op for WebRTC - LiveKit handles cleanup
      // Audio elements are cleaned up when the connection closes
    },
    setDevice: async (config?: Partial<FormatConfig> & OutputDeviceConfig) => {
      // WebRTC only supports changing outputDeviceId
      // sampleRate and format are not supported
      if (config?.sampleRate !== undefined || config?.format !== undefined) {
        throw new Error(
          "WebRTC output device does not support sampleRate or format options"
        );
      }

      const outputDeviceId = config?.outputDeviceId;
      if (!outputDeviceId) {
        // No device ID specified - this is a no-op for WebRTC
        // The default device is already being used
        return;
      }
      await this.setAudioOutputDevice(outputDeviceId);
    },
    setVolume: (volume: number) => {
      this.setAudioVolume(volume);
    },
    interrupt: (_resetDuration?: number) => {
      // No-op for WebRTC - LiveKit handles audio playback and interruption
      // Audio interruption is managed by the server/agent
    },
    getAnalyser: () =>
      this.outputAnalyser as ReturnType<OutputController["getAnalyser"]>,
    getVolume: () => this.outputVolumeProvider.getVolume(),
    getByteFrequencyData: (buffer: Uint8Array<ArrayBuffer>) => {
      this.outputVolumeProvider.getByteFrequencyData(buffer);
    },
    getMediaStream: () => {
      if (!this.isConnected) return undefined;
      if (!this.outputMediaStream && typeof MediaStream !== "undefined") {
        this.outputMediaStream = new MediaStream();
        this.syncOutputMediaStream();
      }
      return this.outputMediaStream ?? undefined;
    },
  };

  private constructor(
    room: Room,
    conversationId: string,
    inputFormat: FormatConfig,
    outputFormat: FormatConfig,
    config: {
      onDebug?: (info: unknown) => void;
      workletPaths?: AudioWorkletConfig["workletPaths"];
    } = {}
  ) {
    super(config);
    this.room = room;
    this.conversationId = conversationId;
    this.inputFormat = inputFormat;
    this.outputFormat = outputFormat;
    this.audioAdapter = createAudioAdapter();
    this.workletPaths = config.workletPaths;

    this.setupRoomEventListeners();
  }

  public static async create(
    config: WebRTCConnectionConfig
  ): Promise<WebRTCConnection> {
    let conversationToken: string;

    // Handle different authentication scenarios
    if ("conversationToken" in config && config.conversationToken) {
      // Direct token provided
      conversationToken = config.conversationToken;
    } else if ("agentId" in config && config.agentId) {
      // Agent ID provided - fetch token from API
      try {
        const { name: source, version } = sourceInfo;
        const configOrigin = config.origin ?? HTTPS_API_ORIGIN;
        const origin = convertWssToHttps(configOrigin); //origin is wss, not https
        let url = `${origin}/v1/convai/conversation/token?agent_id=${config.agentId}&source=${source}&version=${version}`;
        if (config.environment) {
          url += `&environment=${encodeURIComponent(config.environment)}`;
        }
        const response = await fetch(url);

        if (!response.ok) {
          const message = await extractApiErrorMessage(response);
          throw new Error(
            `ElevenLabs API returned ${response.status} ${message}`
          );
        }

        const data: unknown = await response.json();
        if (!isJsonObject(data) || typeof data.token !== "string") {
          throw new Error("No conversation token received from API");
        }
        conversationToken = data.token;

        if (!conversationToken) {
          throw new Error("No conversation token received from API");
        }
      } catch (error) {
        let msg = error instanceof Error ? error.message : String(error);
        if (error instanceof Error && error.message.includes("401")) {
          msg =
            "Your agent has authentication enabled, but no signed URL or conversation token was provided.";
        }

        throw new Error(
          `Failed to fetch conversation token for agent ${config.agentId}: ${msg}`
        );
      }
    } else {
      throw new Error(
        "Either conversationToken or agentId is required for WebRTC connection"
      );
    }

    // livekit-client defaults `singlePeerConnection` to true, which bundles the
    // publisher offer in the JoinRequest and moves the microphone request
    // earlier in the connection sequence. Callers that need the dual peer
    // connection path can opt back into it. Left undefined so the LiveKit
    // default applies unless the caller says otherwise.
    const singlePeerConnection = config.webRtc?.singlePeerConnection;
    const room = new Room(
      singlePeerConnection === undefined ? undefined : { singlePeerConnection }
    );

    let created: WebRTCConnection | undefined;
    try {
      // Create connection instance first to set up event listeners
      const conversationId = `room_${Date.now()}`;
      const inputFormat = parseFormat("pcm_48000");
      const outputFormat = parseFormat("pcm_48000");
      const connection = new WebRTCConnection(
        room,
        conversationId,
        inputFormat,
        outputFormat,
        config
      );
      created = connection;

      // Use configurable LiveKit URL or default if not provided
      const livekitUrl = config.livekitUrl || DEFAULT_LIVEKIT_WS_URL;

      // Enable microphone on SignalConnected (before room.connect resolves).
      // The server may wait for the client to publish audio before fully
      // establishing the subscriber peer connection, matching the behaviour
      // of @livekit/components-react's useLiveKitRoom hook.
      // `setMicrophoneEnabled` cannot take a device, so a configured
      // `inputDeviceId` publishes its own track instead.
      const micEnabled = config.textOnly
        ? Promise.resolve()
        : new Promise<void>((resolve, reject) => {
            room.once(RoomEvent.SignalConnected, () => {
              connection
                .enableMicrophone(config.inputDeviceId)
                .then(() => resolve())
                .catch(reject);
            });
          });

      // Connect to the LiveKit room
      const iceTransportPolicy = config.webRtc?.iceTransportPolicy;
      await room.connect(livekitUrl, conversationToken, {
        rtcConfig: iceTransportPolicy ? { iceTransportPolicy } : undefined,
      });

      // Wait for the Connected event to ensure isConnected is true
      await new Promise<void>(resolve => {
        if (connection.isConnected) {
          resolve();
        } else {
          const onConnected = () => {
            room.off(RoomEvent.Connected, onConnected);
            resolve();
          };
          room.on(RoomEvent.Connected, onConnected);
        }
      });

      // Ensure the microphone was successfully enabled
      await micEnabled;

      // Set up input analyser from the local mic track for volume metering
      const micTrack = room.localParticipant.getTrackPublication(
        Track.Source.Microphone
      )?.track;
      if (micTrack) {
        connection.setupInputAnalyser(micTrack.mediaStreamTrack);
      }

      if (room.name) {
        connection.conversationId =
          room.name.match(/(conv_[a-zA-Z0-9]+)/)?.[0] || room.name;
      }

      if (config.webRtc?.waitForAgent !== false) {
        await waitForAgent(room);
      }

      const overridesEvent = constructOverrides(config);

      connection.debug({
        type: CONVERSATION_INITIATION_CLIENT_DATA_TYPE,
        message: overridesEvent,
      });

      // The conversation cannot start without this payload, so a failed
      // publish has to fail setup. Otherwise create() resolves onto a live
      // room and microphone that the server never initialized a conversation
      // for, and the caller reports a connected session that can never speak.
      await connection.sendRequiredMessage(overridesEvent);

      return connection;
    } catch (error) {
      created?.releaseAudioResources();
      await room.disconnect();
      throw error;
    }
  }

  private setupRoomEventListeners() {
    this.room.on(RoomEvent.Connected, () => {
      this.isConnected = true;
    });

    this.room.on(RoomEvent.Disconnected, reason => {
      this.isConnected = false;
      const context = { type: "close", reason: reason?.toString() };
      this.disconnect(
        DELIBERATE_DISCONNECT_REASONS.has(reason)
          ? { reason: "agent", context }
          : {
              reason: "error",
              message: `LiveKit room disconnected: ${
                DisconnectReason[reason ?? DisconnectReason.UNKNOWN_REASON]
              }`,
              context,
            }
      );
    });

    this.room.on(RoomEvent.ConnectionStateChanged, state => {
      if (state === ConnectionState.Disconnected) {
        this.isConnected = false;
        this.disconnect({
          reason: "error",
          message: `LiveKit connection state changed to ${state}`,
          context: { type: "connection_state_changed" },
        });
      }
    });

    // Handle incoming data messages
    this.room.on(
      RoomEvent.DataReceived,
      (payload: Uint8Array, _participant) => {
        try {
          const message = JSON.parse(new TextDecoder().decode(payload));

          // Audio bytes flow over LiveKit audio tracks, NOT the data channel —
          // but the same JSON message carries the alignment metadata
          // (chars + char_start_times_ms + char_durations_ms). Dropping
          // the whole message drops alignment along with it, which
          // prevents onAudioAlignment from firing on the WebRTC transport
          // even though the WebSocket transport surfaces it correctly.
          // Route audio messages through handleMessage so
          // VoiceConversation.handleAudio can fire onAudioAlignment, then
          // return without re-playing audio_base_64 (LiveKit already
          // plays it via the audio track).
          if (message.type === "audio") {
            if (isValidSocketEvent(message)) {
              this.handleMessage(message);
            }
            return;
          }

          if (isValidSocketEvent(message)) {
            this.handleMessage(message);
          } else {
            console.warn("Invalid socket event received:", message);
          }
        } catch (error) {
          console.warn("Failed to parse incoming data message:", error);
          console.warn("Raw payload:", new TextDecoder().decode(payload));
        }
      }
    );

    this.room.on(
      RoomEvent.TrackSubscribed,
      async (
        track: Track,
        _publication: TrackPublication,
        participant: Participant
      ) => {
        const avatar = isAvatar(this.room, participant);
        if (avatar && track.kind === Track.Kind.Video) {
          this.setAvatarVideoTrack(track.mediaStreamTrack);
        } else if (avatar && track.kind === Track.Kind.Audio) {
          this.avatarAudioTrack = track as RemoteAudioTrack;
          await this.playRemoteAudio(this.avatarAudioTrack);
        } else if (
          track.kind === Track.Kind.Audio &&
          participant.identity.includes("agent")
        ) {
          this.agentAudioTrack = track as RemoteAudioTrack;
          await this.playRemoteAudio(this.agentAudioTrack);
        }
      }
    );

    this.room.on(RoomEvent.TrackUnsubscribed, (track: Track) => {
      if (track.mediaStreamTrack === this.avatarVideoTrack) {
        this.setAvatarVideoTrack(null);
      }
      if (track === this.agentAudioTrack) {
        this.agentAudioTrack = null;
      }
      if (track === this.avatarAudioTrack) {
        this.avatarAudioTrack = null;
        this.voice = "agent";
      }
      if (track === this.capturedTrack) {
        this.capturedTrack = null;
        this.syncOutputMediaStream();
      }
      void this.syncCapture();
    });

    this.room.on(
      RoomEvent.ActiveSpeakersChanged,
      async (speakers: Participant[]) => {
        const speaker = speakers[0];
        if (speaker && isAvatar(this.room, speaker)) {
          this.voice = "avatar";
        } else if (speaker?.identity.startsWith("agent")) {
          this.voice = "agent";
        } else {
          this.updateMode("listening");
          return;
        }
        this.updateMode("speaking");
        await this.syncCapture();
      }
    );

    this.room.on(
      RoomEvent.ParticipantDisconnected,
      (participant: RemoteParticipant) => {
        if (isAvatar(this.room, participant)) {
          this.updateMode("listening");
        } else if (participant.identity?.startsWith("agent")) {
          // A full reconnect drops every remote participant before the room
          // leaves the connected state, so read the state once LiveKit is done.
          queueMicrotask(() => {
            const state = this.room.state;
            this.disconnect(
              state === ConnectionState.Connected
                ? {
                    reason: "agent",
                    context: { type: "close", reason: "agent disconnected" },
                  }
                : {
                    reason: "error",
                    message: `LiveKit connection state changed to ${state}`,
                    context: { type: "connection_state_changed" },
                  }
            );
          });
        }
      }
    );
  }

  private async playRemoteAudio(track: RemoteAudioTrack) {
    if (!this.audioAdapter) return;

    await this.audioAdapter.attachRemoteTrack(track, this.outputDeviceId);
    await this.syncCapture();
    this.onDebug?.({ type: "audio_element_ready" });
  }

  // The agent hands each utterance to the avatar only once the avatar is
  // ready, so capture follows whichever of the two last spoke.
  private async syncCapture() {
    const track =
      this.voice === "avatar" ? this.avatarAudioTrack : this.agentAudioTrack;
    if (!track || track === this.capturedTrack) return;

    this.capturedTrack = track;
    this.syncOutputMediaStream();
    await this.setupAudioCapture(track);
  }

  // Keep the output stream on the track the analyser follows: the agent's, or
  // the avatar's once it speaks. Consumers keep one stream for the session.
  // removeTrack/addTrack fire no events when called from script, so dispatch
  // them; the removed clone is also stopped, so it fires `ended`.
  private syncOutputMediaStream() {
    const stream = this.outputMediaStream;
    if (!stream) return;
    const source = this.capturedTrack?.mediaStreamTrack ?? null;
    const previous = this.outputStreamTrack;
    if (previous?.source === source) return;

    if (previous) {
      this.outputStreamTrack = null;
      stream.removeTrack(previous.clone);
      if (previous.clone !== previous.source) previous.clone.stop();
      dispatchTrackEvent(stream, "removetrack", previous.clone);
    }
    if (source) {
      let clone = source;
      try {
        clone = source.clone();
      } catch {
        // react-native-webrtc does not implement clone(): share the track
        // and leave stopping it to LiveKit
      }
      this.outputStreamTrack = { source, clone };
      stream.addTrack(clone);
      dispatchTrackEvent(stream, "addtrack", clone);
    }
  }

  private setAvatarVideoTrack(track: MediaStreamTrack | null) {
    if (track === this.avatarVideoTrack) return;

    this.avatarVideoTrack = track;
    this.avatarVideoTrackListeners.forEach(listener => listener(track));
  }

  // TODO(AVE-792): reached through `./experimental` until the public API ships.
  private onAvatarVideoTrack(
    callback: (track: MediaStreamTrack | null) => void
  ): () => void {
    this.avatarVideoTrackListeners.add(callback);
    callback(this.avatarVideoTrack);
    return () => {
      this.avatarVideoTrackListeners.delete(callback);
    };
  }

  public close() {
    if (this.isConnected) {
      // Mark the session ended before LiveKit reports the disconnect, so a
      // device switch still capturing a track sees the teardown when it resumes.
      this.isConnected = false;
      try {
        // Explicitly stop all local tracks before disconnecting to ensure microphone is released
        this.room.localParticipant.audioTrackPublications.forEach(
          publication => {
            if (publication.track) {
              publication.track.stop();
            }
          }
        );
      } catch (error) {
        console.warn("Error stopping local tracks:", error);
      }

      this.releaseAudioResources();
      this.room.disconnect();
    }
  }

  private releaseAudioResources() {
    this.audioAdapter?.cleanup();
    this.inputAnalyser = undefined;
    this.outputAnalyser = undefined;
    this.inputVolumeProvider = NO_VOLUME;
    this.outputVolumeProvider = NO_VOLUME;
    this.agentAudioTrack = null;
    this.avatarAudioTrack = null;
    this.capturedTrack = null;
    this.syncOutputMediaStream();
    this.outputMediaStream = null;
    this.setAvatarVideoTrack(null);
  }

  public async sendMessage(message: OutgoingSocketEvent) {
    if (!this.isConnected || !this.room.localParticipant) {
      console.warn(
        "Cannot send message: room not connected or no local participant"
      );
      return;
    }

    // In WebRTC mode, audio is sent via published tracks, not data messages
    if ("user_audio_chunk" in message) {
      // Ignore audio data messages - audio flows through WebRTC tracks
      return;
    }

    this.handleOutgoingMessage(message);
    try {
      await this.publishMessage(message);
    } catch (error) {
      this.debug({
        type: "send_message_error",
        message: {
          message,
          error,
        },
      });
      console.error("Failed to send message via WebRTC:", error);
    }
  }

  /**
   * Sends a message the session cannot proceed without, surfacing failures to
   * the caller instead of absorbing them the way {@link sendMessage} does.
   */
  private async sendRequiredMessage(message: OutgoingSocketEvent) {
    if (!this.isConnected || !this.room.localParticipant) {
      throw new Error(
        "Cannot send message: room not connected or no local participant"
      );
    }

    this.handleOutgoingMessage(message);
    await this.publishMessage(message);
  }

  private async publishMessage(message: OutgoingSocketEvent) {
    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify(message));

    await this.room.localParticipant.publishData(data, { reliable: true });
  }

  // Get the room instance for advanced usage
  public getRoom(): Room {
    return this.room;
  }

  /**
   * Delegates input volume analysis to the audio adapter (if present).
   * Called once during create() and again after an input device switch
   * so the analyser follows the active mic track.
   */
  private setupInputAnalyser(mediaStreamTrack: MediaStreamTrack): void {
    if (!this.audioAdapter) return;

    try {
      const result = this.audioAdapter.setupInputAnalysis(mediaStreamTrack);
      this.inputVolumeProvider = result.volumeProvider;
      this.inputAnalyser = result.analyser;
    } catch (error) {
      // Don't reset inputVolumeProvider here — an external provider (e.g.
      // React Native's native volume layer) may still be valid.
      console.warn(
        "[ConversationalAI] Failed to set up input volume analyser:",
        error
      );
    }
  }

  public setInputVolumeProvider(provider: VolumeProvider) {
    this.inputVolumeProvider = provider;
  }

  public setOutputVolumeProvider(provider: VolumeProvider) {
    this.outputVolumeProvider = provider;
  }

  private async setupAudioCapture(track: RemoteAudioTrack) {
    if (!this.audioAdapter) return;

    try {
      const onAudioData = (audioData: ArrayBuffer, maxVolume: number) => {
        // Only send audio if there's significant volume (not just silence)
        if (maxVolume > AUDIO_VOLUME_THRESHOLD) {
          // Convert to base64
          const base64Audio = arrayBufferToBase64(audioData);

          // Use sequential event ID for proper feedback tracking
          const eventId = this.audioEventId++;

          // Trigger the onAudio callback by simulating an audio event
          this.handleMessage({
            type: "audio",
            audio_event: {
              audio_base_64: base64Audio,
              event_id: eventId,
            },
          });
        }
      };

      const result = await this.audioAdapter.setupOutputAnalysis(
        track,
        this.outputFormat,
        onAudioData,
        this.workletPaths
      );

      this.outputVolumeProvider = result.volumeProvider;
      this.outputAnalyser = result.analyser;
    } catch (error) {
      console.warn("Failed to set up audio capture:", error);
    }
  }

  public setAudioVolume(volume: number) {
    this.audioAdapter?.setVolume(volume);
  }

  public async setAudioOutputDevice(deviceId: string): Promise<void> {
    if (!this.audioAdapter) {
      throw new Error(
        "Cannot set output device: no audio adapter available on this platform"
      );
    }

    await this.audioAdapter.setOutputDevice(deviceId);

    // Store the device ID for future audio elements
    this.outputDeviceId = deviceId;
  }

  public async setAudioInputDevice(deviceId: string): Promise<void> {
    if (!this.isConnected || !this.room.localParticipant) {
      throw new Error(
        "Cannot change input device: room not connected or no local participant"
      );
    }

    // Acquire the new track before releasing the old one, so a failed capture
    // leaves the live microphone published.
    const audioTrack = await this.createMicrophoneTrack(deviceId);

    if (!this.isConnected || !this.room.localParticipant) {
      // The session ended while the new device was being captured. Stop the
      // track now instead of publishing it onto a disconnected room.
      audioTrack.stop();
      throw new Error(
        "Cannot change input device: room not connected or no local participant"
      );
    }

    try {
      const currentMicTrackPublication =
        this.room.localParticipant.getTrackPublication(Track.Source.Microphone);
      if (currentMicTrackPublication?.track) {
        await this.room.localParticipant.unpublishTrack(
          currentMicTrackPublication.track
        );
      }

      // Publish muted rather than muting afterwards, so a muted session never
      // sends audio from the new device.
      if (this._isMuted) {
        await audioTrack.mute();
      }

      // The session may have ended while the old track was being unpublished.
      if (!this.isConnected || !this.room.localParticipant) {
        throw new Error(
          "Cannot change input device: room not connected or no local participant"
        );
      }

      await this.room.localParticipant.publishTrack(audioTrack, {
        name: "microphone",
        source: Track.Source.Microphone,
      });

      // The session may have ended while the track was being published.
      if (!this.isConnected || !this.room.localParticipant) {
        audioTrack.stop();
        throw new Error(
          "Cannot change input device: room not connected or no local participant"
        );
      }
    } catch (error) {
      // A switch that ends with the session is expected teardown, not an error.
      if (this.isConnected) {
        console.error("Failed to change input device:", error);
      }

      const publication = this.room.localParticipant.getTrackPublication(
        Track.Source.Microphone
      );
      if (publication?.track !== audioTrack) {
        audioTrack.stop();
      }
      if (!publication?.track && this.isConnected) {
        // The old track is already gone, so recover onto the default device
        // rather than leaving the session without a microphone.
        try {
          await this.room.localParticipant.setMicrophoneEnabled(!this._isMuted);
          const recoveredTrack = this.room.localParticipant.getTrackPublication(
            Track.Source.Microphone
          )?.track;
          if (recoveredTrack) {
            this.setupInputAnalyser(recoveredTrack.mediaStreamTrack);
          }
        } catch (recoveryError) {
          console.error(
            "Failed to recover microphone after device switch error:",
            recoveryError
          );
        }
      }

      throw error;
    }

    this.setupInputAnalyser(audioTrack.mediaStreamTrack);
  }

  private async enableMicrophone(inputDeviceId?: string): Promise<void> {
    if (!inputDeviceId) {
      await this.room.localParticipant.setMicrophoneEnabled(true);
      return;
    }

    const audioTrack = await this.createMicrophoneTrack(inputDeviceId);

    // SignalConnected fires before Connected, so isConnected is still false
    // while the session is starting up; the room state is the teardown
    // signal here instead.
    if (
      this.room.state === ConnectionState.Disconnected ||
      !this.room.localParticipant
    ) {
      audioTrack.stop();
      throw new Error(
        "Cannot change input device: room not connected or no local participant"
      );
    }

    try {
      await this.room.localParticipant.publishTrack(audioTrack, {
        name: "microphone",
        source: Track.Source.Microphone,
      });
    } catch (error) {
      // An unpublished track is unknown to the room, so disconnecting would
      // leave the device captured.
      audioTrack.stop();
      throw error;
    }
  }

  private createMicrophoneTrack(deviceId: string): Promise<LocalAudioTrack> {
    return createLocalAudioTrack({
      deviceId: { exact: deviceId },
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: { ideal: 1 },
    });
  }
}
