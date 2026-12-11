import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Track mock calls using a global object that can be accessed after mocking
const mockCalls = {
  setMicrophoneEnabled: [] as boolean[],
};

vi.mock("livekit-client", async importOriginal => {
  const { DisconnectReason } =
    await importOriginal<typeof import("livekit-client")>();
  const mockLocalParticipant = {
    setMicrophoneEnabled: vi.fn((enabled: boolean) => {
      (globalThis as Record<string, unknown>).__mockCalls__ ??= {
        setMicrophoneEnabled: [],
      };
      (
        (globalThis as Record<string, unknown>)
          .__mockCalls__ as typeof mockCalls
      ).setMicrophoneEnabled.push(enabled);
      return Promise.resolve();
    }),
    publishData: vi.fn(() => Promise.resolve()),
    audioTrackPublications: new Map(),
    getTrackPublication: vi.fn(),
    unpublishTrack: vi.fn(() => Promise.resolve()),
    publishTrack: vi.fn(() => Promise.resolve()),
  };

  const mockRoom = {
    connect: vi.fn(() => Promise.resolve()),
    disconnect: vi.fn(),
    on: vi.fn(),
    once: vi.fn(),
    off: vi.fn(),
    localParticipant: mockLocalParticipant,
    name: "conv_test123",
    remoteParticipants: new Map([["agent-test", { identity: "agent-test" }]]),
  };

  return {
    Room: vi.fn(function Room() {
      return mockRoom;
    }),
    RoomEvent: {
      Connected: "connected",
      SignalConnected: "signalConnected",
      Disconnected: "disconnected",
      ConnectionStateChanged: "connectionStateChanged",
      DataReceived: "dataReceived",
      TrackSubscribed: "trackSubscribed",
      TrackUnsubscribed: "trackUnsubscribed",
      ActiveSpeakersChanged: "activeSpeakersChanged",
      ParticipantConnected: "participantConnected",
      ParticipantDisconnected: "participantDisconnected",
    },
    Track: {
      Kind: { Audio: "audio", Video: "video" },
      Source: { Microphone: "microphone" },
    },
    ConnectionState: {
      Connected: "connected",
      Disconnected: "disconnected",
      Reconnecting: "reconnecting",
      SignalReconnecting: "signalReconnecting",
    },
    DisconnectReason,
    createLocalAudioTrack: vi.fn(),
  };
});

import { WebRTCConnection } from "./WebRTCConnection.js";
import { Room, createLocalAudioTrack, DisconnectReason } from "livekit-client";
import { setWebRTCAudioAdapterFactory } from "../WebRTCAudioAdapter.js";
import { WebAudioAdapter } from "../platform/web/webAudioAdapter.js";
import { NO_VOLUME } from "./volumeProvider.js";
import type { PongEvent } from "./events.js";
import { enableAvatarVideo, onAvatarVideoTrack } from "../experimental.js";
import type { Conversation } from "../index.js";

describe("WebRTCConnection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    (globalThis as Record<string, unknown>).__mockCalls__ = {
      setMicrophoneEnabled: [],
    };
  });

  it("preserves external volume provider when AudioContext is unavailable", async () => {
    const mockRoom = new Room() as any;

    // Mock track returned by getTrackPublication (the "old" mic track)
    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      stop: vi.fn(() => Promise.resolve()),
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockReturnValue({ track: oldMockTrack });

    // Mock createLocalAudioTrack to return a "new" track after device switch
    const newMockTrack = {
      mediaStreamTrack: { id: "new-track", kind: "audio" },
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValue(
      newMockTrack
    );

    // Set up room event mocks so create() resolves
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    // Simulate an external volume provider (e.g. React Native's native layer)
    connection.setInputVolumeProvider({
      getVolume: () => 0.42,
      getByteFrequencyData: () => {},
    });
    expect(connection.input.getVolume()).toBe(0.42);

    // Switch input device — AudioContext will fail with mock tracks (as on RN),
    // so the external provider should be preserved rather than clobbered.
    await connection.setAudioInputDevice("new-device-id");

    expect(connection.input.getVolume()).toBe(0.42);

    connection.close();
  });

  it("passes webRtc.iceTransportPolicy through to room.connect", async () => {
    const mockRoom = new Room() as any;
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
      webRtc: { iceTransportPolicy: "relay" },
    });

    expect(mockRoom.connect).toHaveBeenCalledWith(
      expect.any(String),
      "test-token",
      { rtcConfig: { iceTransportPolicy: "relay" } }
    );

    connection.close();
  });

  describe("webRtc.singlePeerConnection", () => {
    // Options the Room constructor was last called with, if any.
    function lastRoomOptions(): { singlePeerConnection?: boolean } | undefined {
      return (Room as unknown as ReturnType<typeof vi.fn>).mock.calls.at(
        -1
      )?.[0];
    }

    // Returns a room mock whose connect sequence resolves, so create() runs to
    // completion and we can inspect how the Room itself was constructed.
    function mockConnectingRoom() {
      const mockRoom = new Room() as any;
      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "connected") {
            queueMicrotask(callback);
          }
        }
      );
      (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "signalConnected") {
            queueMicrotask(callback);
          }
        }
      );
      return mockRoom;
    }

    it("forces the dual peer connection path when set to false", async () => {
      mockConnectingRoom();

      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
        webRtc: { singlePeerConnection: false },
      });

      expect(Room).toHaveBeenLastCalledWith({ singlePeerConnection: false });

      connection.close();
    });

    it("passes the option through when set to true", async () => {
      mockConnectingRoom();

      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
        webRtc: { singlePeerConnection: true },
      });

      expect(Room).toHaveBeenLastCalledWith({ singlePeerConnection: true });

      connection.close();
    });

    // The back-compat control: an unset option must leave livekit-client's own
    // default in place rather than pinning it from here. Asserts that no mode
    // was pinned rather than the exact call arity, since `new Room()` and
    // `new Room(undefined)` are the same thing to LiveKit.
    it("leaves the LiveKit default alone when the option is omitted", async () => {
      mockConnectingRoom();

      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });

      expect(lastRoomOptions()?.singlePeerConnection).toBeUndefined();

      connection.close();
    });

    // The two webRtc options are independent: setting the sibling must not
    // start pinning the peer connection mode.
    it("does not pin the peer connection mode when only iceTransportPolicy is set", async () => {
      mockConnectingRoom();

      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
        webRtc: { iceTransportPolicy: "relay" },
      });

      expect(lastRoomOptions()?.singlePeerConnection).toBeUndefined();

      connection.close();
    });
  });

  it("reconnects input analyser after unmuting", async () => {
    const mockRoom = new Room() as any;

    const mockMediaStreamTrack = { id: "mic-track", kind: "audio" };
    const mockTrack = {
      mediaStreamTrack: mockMediaStreamTrack,
      mute: vi.fn(() => Promise.resolve()),
      unmute: vi.fn(() => Promise.resolve()),
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockReturnValue({ track: mockTrack });

    // Set up room event mocks so create() resolves
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    // Mock AudioContext so setupInputAnalyser succeeds via the web adapter
    const mockAnalyser = {
      frequencyBinCount: 128,
      getByteFrequencyData: vi.fn(),
      getFloatTimeDomainData: vi.fn(),
    };
    const mockSource = { connect: vi.fn() };
    const MockAudioContext = vi.fn(() => ({
      createAnalyser: vi.fn(() => mockAnalyser),
      createMediaStreamSource: vi.fn(() => mockSource),
      close: vi.fn(() => Promise.resolve()),
      sampleRate: 44100,
    }));
    vi.stubGlobal("AudioContext", MockAudioContext);
    vi.stubGlobal(
      "MediaStream",
      vi.fn((tracks: unknown[]) => ({ getTracks: () => tracks }))
    );

    // Register the web audio adapter so WebRTCConnection delegates to it
    setWebRTCAudioAdapterFactory(() => new WebAudioAdapter());

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    // Initial setup during create() may call AudioContext
    const callsBeforeMute = MockAudioContext.mock.calls.length;

    // Mute — should NOT reconnect analyser
    await connection.input.setMuted(true);
    expect(MockAudioContext.mock.calls.length).toBe(callsBeforeMute);
    expect(connection.input.isMuted()).toBe(true);

    // Unmute — should reconnect analyser with the current track
    await connection.input.setMuted(false);
    expect(MockAudioContext.mock.calls.length).toBe(callsBeforeMute + 1);
    expect(connection.input.isMuted()).toBe(false);

    connection.close();
  });

  it("sets isMuted and zeros volume even when track.mute() throws", async () => {
    const mockRoom = new Room() as any;

    const mockTrack = {
      mediaStreamTrack: { id: "mic-track", kind: "audio" },
      mute: vi.fn(() => Promise.resolve()),
      unmute: vi.fn(() => Promise.resolve()),
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockReturnValue({ track: mockTrack });

    // Set up room event mocks so create() resolves
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    // Simulate a native volume provider (like React Native)
    connection.setInputVolumeProvider({
      getVolume: () => 0.75,
      getByteFrequencyData: (buf: Uint8Array) => buf.fill(200),
    });
    expect(connection.input.getVolume()).toBe(0.75);

    // Now make both track.mute() and setMicrophoneEnabled throw
    // (simulates RN environment where these operations may not be supported)
    mockTrack.mute.mockRejectedValueOnce(new Error("mute unsupported"));
    (
      mockRoom.localParticipant.setMicrophoneEnabled as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new Error("setMicrophoneEnabled unsupported"));

    // Mute — even though track.mute() and setMicrophoneEnabled both throw,
    // isMuted should already be set and volume should return 0
    await connection.input.setMuted(true).catch(() => {});
    expect(connection.input.isMuted()).toBe(true);
    expect(connection.input.getVolume()).toBe(0);

    connection.close();
  });

  describe("disconnection context", () => {
    async function createWithHandlers() {
      const mockRoom = new Room() as any;
      const eventHandlers = new Map<string, (...args: unknown[]) => void>();

      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: (...args: unknown[]) => void) => {
          eventHandlers.set(event, callback);
          if (event === "connected") {
            queueMicrotask(() => callback());
          }
        }
      );
      (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: (...args: unknown[]) => void) => {
          if (event === "signalConnected") {
            queueMicrotask(() => callback());
          }
        }
      );

      mockRoom.state = "connected";

      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });

      return { connection, eventHandlers, mockRoom };
    }

    it("emits agent disconnect with context on RoomEvent.Disconnected", async () => {
      const { connection, eventHandlers } = await createWithHandlers();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      eventHandlers.get("disconnected")?.(DisconnectReason.CLIENT_INITIATED);

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "agent",
        context: {
          type: "close",
          reason: String(DisconnectReason.CLIENT_INITIATED),
        },
      });
    });

    it.each(
      [
        DisconnectReason.ROOM_DELETED,
        DisconnectReason.ROOM_CLOSED,
        DisconnectReason.PARTICIPANT_REMOVED,
      ].map(reason => ({ reason, name: DisconnectReason[reason] }))
    )(
      "reports the agent when the server closes the room with $name",
      async ({ reason }) => {
        const { connection, eventHandlers } = await createWithHandlers();
        const onDisconnect = vi.fn();
        connection.onDisconnect(onDisconnect);

        eventHandlers.get("disconnected")?.(reason);

        expect(onDisconnect).toHaveBeenCalledOnce();
        expect(onDisconnect).toHaveBeenCalledWith({
          reason: "agent",
          context: { type: "close", reason: String(reason) },
        });
      }
    );

    it.each(
      [
        DisconnectReason.UNKNOWN_REASON,
        DisconnectReason.SERVER_SHUTDOWN,
        DisconnectReason.JOIN_FAILURE,
        DisconnectReason.SIGNAL_CLOSE,
        DisconnectReason.CONNECTION_TIMEOUT,
        DisconnectReason.MEDIA_FAILURE,
        DisconnectReason.AGENT_ERROR,
      ].map(reason => ({ reason, name: DisconnectReason[reason] }))
    )(
      "reports an error when the room disconnects with $name",
      async ({ reason }) => {
        const { connection, eventHandlers } = await createWithHandlers();
        const onDisconnect = vi.fn();
        connection.onDisconnect(onDisconnect);

        eventHandlers.get("disconnected")?.(reason);

        expect(onDisconnect).toHaveBeenCalledOnce();
        expect(onDisconnect).toHaveBeenCalledWith({
          reason: "error",
          message: `LiveKit room disconnected: ${DisconnectReason[reason]}`,
          context: { type: "close", reason: String(reason) },
        });
      }
    );

    // LiveKit emits Disconnected without a reason when it gives up
    // reconnecting.
    it("reports an error when the room disconnects without a reason", async () => {
      const { connection, eventHandlers } = await createWithHandlers();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      eventHandlers.get("disconnected")?.(undefined);

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "error",
        message: "LiveKit room disconnected: UNKNOWN_REASON",
        context: { type: "close", reason: undefined },
      });
    });

    it("emits error disconnect with context on ConnectionStateChanged to Disconnected", async () => {
      const { connection, eventHandlers } = await createWithHandlers();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      eventHandlers.get("connectionStateChanged")?.("disconnected");

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "error",
        message: "LiveKit connection state changed to disconnected",
        context: { type: "connection_state_changed" },
      });
    });

    it("emits agent disconnect with context on agent ParticipantDisconnected", async () => {
      const { connection, eventHandlers } = await createWithHandlers();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      eventHandlers.get("participantDisconnected")?.({
        identity: "agent_123",
      });
      await Promise.resolve();

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "agent",
        context: { type: "close", reason: "agent disconnected" },
      });
    });

    // A full reconnect drops every remote participant before the room leaves
    // the connected state, so the agent's departure is a symptom of the
    // failure rather than the agent ending the call.
    it.each(["reconnecting", "signalReconnecting"])(
      "reports an error when the agent drops out while the room is %s",
      async state => {
        const { connection, eventHandlers, mockRoom } =
          await createWithHandlers();
        const onDisconnect = vi.fn();
        connection.onDisconnect(onDisconnect);

        eventHandlers.get("participantDisconnected")?.({
          identity: "agent_123",
        });
        mockRoom.state = state;
        eventHandlers.get("connectionStateChanged")?.(state);
        await Promise.resolve();

        expect(onDisconnect).toHaveBeenCalledOnce();
        expect(onDisconnect).toHaveBeenCalledWith({
          reason: "error",
          message: `LiveKit connection state changed to ${state}`,
          context: { type: "connection_state_changed" },
        });
      }
    );

    it("keeps an error reported after the agent drops out of a failing room", async () => {
      const { connection, eventHandlers, mockRoom } =
        await createWithHandlers();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      eventHandlers.get("participantDisconnected")?.({
        identity: "agent_123",
      });
      mockRoom.state = "disconnected";
      eventHandlers.get("connectionStateChanged")?.("disconnected");
      eventHandlers.get("disconnected")?.(DisconnectReason.SIGNAL_CLOSE);
      await Promise.resolve();

      expect(onDisconnect).toHaveBeenCalledOnce();
      expect(onDisconnect).toHaveBeenCalledWith(
        expect.objectContaining({ reason: "error" })
      );
    });

    it("ignores a non-agent participant leaving", async () => {
      const { connection, eventHandlers } = await createWithHandlers();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      eventHandlers.get("participantDisconnected")?.({ identity: "user_1" });
      await Promise.resolve();

      expect(onDisconnect).not.toHaveBeenCalled();
    });
  });

  it.each([
    { textOnly: true, shouldEnableMic: false },
    { textOnly: false, shouldEnableMic: true },
  ])(
    "textOnly=$textOnly should enable microphone=$shouldEnableMic",
    async ({ textOnly, shouldEnableMic }) => {
      const mockRoom = new Room();
      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "connected") {
            queueMicrotask(callback);
          }
        }
      );
      (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "signalConnected") {
            queueMicrotask(callback);
          }
        }
      );

      try {
        await WebRTCConnection.create({
          conversationToken: "test-token",
          connectionType: "webrtc",
          textOnly,
        });
      } catch {
        // Connection may fail in test environment
      }

      const calls = (
        (globalThis as Record<string, unknown>)
          .__mockCalls__ as typeof mockCalls
      ).setMicrophoneEnabled;

      if (shouldEnableMic) {
        expect(calls).toContain(true);
      } else {
        expect(calls).not.toContain(true);
      }
    }
  );

  it("publishes a track from the configured inputDeviceId instead of the default mic", async () => {
    const mockRoom = new Room() as any;
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const newMockTrack = {
      mediaStreamTrack: { id: "selected-device-track", kind: "audio" },
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValue(
      newMockTrack
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
      inputDeviceId: "selected-mic-id",
    });

    // The selected device must drive the published track, not the default mic.
    expect(createLocalAudioTrack).toHaveBeenCalledWith(
      expect.objectContaining({
        deviceId: { exact: "selected-mic-id" },
      })
    );
    expect(mockRoom.localParticipant.publishTrack).toHaveBeenCalledWith(
      newMockTrack,
      expect.objectContaining({ source: "microphone" })
    );
    // And the default-mic path must not have run.
    const micCalls = (
      (globalThis as Record<string, unknown>).__mockCalls__ as typeof mockCalls
    ).setMicrophoneEnabled;
    expect(micCalls).not.toContain(true);

    connection.close();
  });

  it("falls back to setMicrophoneEnabled when no inputDeviceId is configured", async () => {
    const mockRoom = new Room() as any;
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    expect(createLocalAudioTrack).not.toHaveBeenCalled();
    const micCalls = (
      (globalThis as Record<string, unknown>).__mockCalls__ as typeof mockCalls
    ).setMicrophoneEnabled;
    expect(micCalls).toContain(true);

    connection.close();
  });

  it("keeps the previous mic published when setAudioInputDevice re-acquire fails", async () => {
    const mockRoom = new Room() as any;

    // Existing published mic track stays alive when the new capture fails.
    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      stop: vi.fn(() => Promise.resolve()),
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockReturnValue({ track: oldMockTrack });

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    // Re-acquire the new device fails. The old track must NOT be stopped or
    // unpublished, so the call keeps working audio.
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      new Error("device unavailable")
    );

    await expect(
      connection.setAudioInputDevice("missing-device-id")
    ).rejects.toThrow("device unavailable");

    expect(oldMockTrack.stop).not.toHaveBeenCalled();
    expect(mockRoom.localParticipant.unpublishTrack).not.toHaveBeenCalled();

    connection.close();
  });

  it("recovers onto the default mic when publishing the new device fails", async () => {
    const mockRoom = new Room() as any;

    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      stop: vi.fn(),
    };
    // Model LiveKit: unpublishTrack removes the publication before resolving.
    let micPublication: { track: unknown } | undefined = {
      track: oldMockTrack,
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockImplementation(() => micPublication);
    (
      mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      micPublication = undefined;
      return Promise.resolve();
    });

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    const newMockTrack = {
      mediaStreamTrack: { id: "new-track", kind: "audio" },
      stop: vi.fn(),
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      newMockTrack
    );
    (
      mockRoom.localParticipant.publishTrack as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new Error("publish failed"));
    // Ignore the default mic enabled at connect time.
    (
      (globalThis as Record<string, unknown>).__mockCalls__ as typeof mockCalls
    ).setMicrophoneEnabled.length = 0;

    await expect(
      connection.setAudioInputDevice("selected-mic-id")
    ).rejects.toThrow("publish failed");

    // The old track is gone, so the unpublished new track is released and the
    // session falls back to the default device instead of going silent.
    expect(newMockTrack.stop).toHaveBeenCalled();
    const micCalls = (
      (globalThis as Record<string, unknown>).__mockCalls__ as typeof mockCalls
    ).setMicrophoneEnabled;
    expect(micCalls).toContain(true);

    connection.close();
  });

  it("keeps the new track published when the swap succeeds", async () => {
    const mockRoom = new Room() as any;

    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      stop: vi.fn(),
    };
    let micPublication: { track: unknown } | undefined = {
      track: oldMockTrack,
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockImplementation(() => micPublication);
    (
      mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      micPublication = undefined;
      return Promise.resolve();
    });

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    const newMockTrack = {
      mediaStreamTrack: { id: "new-track", kind: "audio" },
      stop: vi.fn(),
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      newMockTrack
    );

    await connection.setAudioInputDevice("selected-mic-id");

    expect(newMockTrack.stop).not.toHaveBeenCalled();
    expect(mockRoom.localParticipant.unpublishTrack).toHaveBeenCalledWith(
      oldMockTrack
    );
    // unpublishTrack stops the track it removes.
    expect(oldMockTrack.stop).not.toHaveBeenCalled();

    connection.close();
  });

  it("releases the mic when publishing at session start fails", async () => {
    const mockRoom = new Room() as any;
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const newMockTrack = {
      mediaStreamTrack: { id: "selected-device-track", kind: "audio" },
      stop: vi.fn(),
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValue(
      newMockTrack
    );
    // The track never reaches the room, so disconnecting cannot release it.
    (
      mockRoom.localParticipant.publishTrack as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new Error("publish failed"));

    await expect(
      WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
        inputDeviceId: "selected-mic-id",
      })
    ).rejects.toThrow("publish failed");

    expect(newMockTrack.stop).toHaveBeenCalled();
  });

  it("releases the mic when the room disconnects while the session-start capture is pending", async () => {
    const mockRoom = new Room() as any;
    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    // SignalConnected fires while the room is still connecting, so the
    // session-start capture must not treat "not yet connected" as teardown.
    mockRoom.state = "connecting";

    const newMockTrack = {
      mediaStreamTrack: { id: "selected-device-track", kind: "audio" },
      stop: vi.fn(),
    };
    let resolveCapture!: (track: unknown) => void;
    const capturePromise = new Promise<unknown>(resolve => {
      resolveCapture = resolve;
    });
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockImplementationOnce(
      () => capturePromise
    );

    const createPromise = WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
      inputDeviceId: "selected-mic-id",
    });
    await vi.waitFor(() => expect(createLocalAudioTrack).toHaveBeenCalled());

    // The room mock is shared across tests, so restore its state.
    const previousState = mockRoom.state;
    mockRoom.state = "disconnected";
    resolveCapture(newMockTrack);

    try {
      await expect(createPromise).rejects.toThrow("room not connected");
      expect(newMockTrack.stop).toHaveBeenCalled();
      expect(mockRoom.localParticipant.publishTrack).not.toHaveBeenCalledWith(
        newMockTrack,
        expect.anything()
      );
    } finally {
      mockRoom.state = previousState;
    }
  });

  it("publishes the new device muted when the session is muted", async () => {
    const mockRoom = new Room() as any;

    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      mute: vi.fn(() => Promise.resolve()),
      unmute: vi.fn(() => Promise.resolve()),
      stop: vi.fn(),
    };
    let micPublication: { track: unknown } | undefined = {
      track: oldMockTrack,
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockImplementation(() => micPublication);
    (
      mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      micPublication = undefined;
      return Promise.resolve();
    });

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    await connection.input.setMuted(true);

    const newMockTrack = {
      mediaStreamTrack: { id: "new-track", kind: "audio" },
      mute: vi.fn(() => Promise.resolve()),
      stop: vi.fn(),
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      newMockTrack
    );

    await connection.setAudioInputDevice("selected-mic-id");

    // Muted before publishing, so the agent never receives audio from the
    // device the user swapped to while muted.
    expect(newMockTrack.mute).toHaveBeenCalled();
    const muteCallOrder = newMockTrack.mute.mock.invocationCallOrder[0];
    const publishCallOrder = (
      mockRoom.localParticipant.publishTrack as ReturnType<typeof vi.fn>
    ).mock.invocationCallOrder[0];
    expect(muteCallOrder).toBeLessThan(publishCallOrder);
    expect(connection.input.isMuted()).toBe(true);

    connection.close();
  });

  it("recovers a muted session without republishing live audio", async () => {
    const mockRoom = new Room() as any;

    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      mute: vi.fn(() => Promise.resolve()),
      unmute: vi.fn(() => Promise.resolve()),
      stop: vi.fn(),
    };
    let micPublication: { track: unknown } | undefined = {
      track: oldMockTrack,
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockImplementation(() => micPublication);
    (
      mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      micPublication = undefined;
      return Promise.resolve();
    });

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    await connection.input.setMuted(true);

    const newMockTrack = {
      mediaStreamTrack: { id: "new-track", kind: "audio" },
      mute: vi.fn(() => Promise.resolve()),
      stop: vi.fn(),
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      newMockTrack
    );
    (
      mockRoom.localParticipant.publishTrack as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new Error("publish failed"));
    (
      (globalThis as Record<string, unknown>).__mockCalls__ as typeof mockCalls
    ).setMicrophoneEnabled.length = 0;

    await expect(
      connection.setAudioInputDevice("selected-mic-id")
    ).rejects.toThrow("publish failed");

    // Recovery must honour the mute state instead of going live.
    const micCalls = (
      (globalThis as Record<string, unknown>).__mockCalls__ as typeof mockCalls
    ).setMicrophoneEnabled;
    expect(micCalls).toEqual([false]);
    expect(connection.input.isMuted()).toBe(true);

    connection.close();
  });

  it("reconnects the input analyser to the recovered mic", async () => {
    const mockRoom = new Room() as any;

    const oldMockTrack = {
      mediaStreamTrack: { id: "old-track", kind: "audio" },
      stop: vi.fn(),
    };
    const recoveredTrack = {
      mediaStreamTrack: { id: "recovered-track", kind: "audio" },
      stop: vi.fn(),
    };
    let micPublication: { track: unknown } | undefined = {
      track: oldMockTrack,
    };
    (
      mockRoom.localParticipant.getTrackPublication as ReturnType<typeof vi.fn>
    ).mockImplementation(() => micPublication);
    (
      mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      micPublication = undefined;
      return Promise.resolve();
    });
    // The default mic comes back published once recovery enables it, leaving
    // the connect-time publication alone.
    (
      mockRoom.localParticipant.setMicrophoneEnabled as ReturnType<typeof vi.fn>
    ).mockImplementation(() => {
      micPublication ??= { track: recoveredTrack };
      return Promise.resolve();
    });

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "connected") {
          queueMicrotask(callback);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const analysedTracks: unknown[] = [];
    setWebRTCAudioAdapterFactory(() => {
      const adapter = new WebAudioAdapter() as any;
      const setupInputAnalysis = adapter.setupInputAnalysis.bind(adapter);
      adapter.setupInputAnalysis = (track: unknown) => {
        analysedTracks.push(track);
        return setupInputAnalysis(track);
      };
      return adapter;
    });

    const mockAnalyser = {
      frequencyBinCount: 128,
      getByteFrequencyData: vi.fn(),
      getFloatTimeDomainData: vi.fn(),
    };
    const mockSource = { connect: vi.fn() };
    vi.stubGlobal(
      "AudioContext",
      vi.fn(() => ({
        createAnalyser: vi.fn(() => mockAnalyser),
        createMediaStreamSource: vi.fn(() => mockSource),
        close: vi.fn(() => Promise.resolve()),
        sampleRate: 44100,
      }))
    );
    vi.stubGlobal(
      "MediaStream",
      vi.fn((tracks: unknown[]) => ({ getTracks: () => tracks }))
    );

    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });

    const newMockTrack = {
      mediaStreamTrack: { id: "new-track", kind: "audio" },
      mute: vi.fn(() => Promise.resolve()),
      stop: vi.fn(),
    };
    (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      newMockTrack
    );
    (
      mockRoom.localParticipant.publishTrack as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new Error("publish failed"));

    await expect(
      connection.setAudioInputDevice("selected-mic-id")
    ).rejects.toThrow("publish failed");

    // Metering must follow the live mic, not the track recovery replaced.
    expect(analysedTracks.at(-1)).toBe(recoveredTrack.mediaStreamTrack);

    connection.close();
  });

  describe("changeInputDevice during session teardown", () => {
    async function createConnectedConnection() {
      const mockRoom = new Room() as any;
      const eventHandlers = new Map<string, (...args: unknown[]) => void>();

      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: (...args: unknown[]) => void) => {
          eventHandlers.set(event, callback);
          if (event === "connected") {
            queueMicrotask(() => callback());
          }
        }
      );
      (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: (...args: unknown[]) => void) => {
          if (event === "signalConnected") {
            queueMicrotask(() => callback());
          }
        }
      );

      mockRoom.state = "connected";
      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });
      return { connection, eventHandlers, mockRoom };
    }

    // Read the mock's own call log: an earlier test replaces
    // setMicrophoneEnabled with an implementation that never updates
    // __mockCalls__, so counting through the global would compare zero to
    // zero and miss an unwanted default-microphone capture.
    function microphoneEnabledCalls(mockRoom: {
      localParticipant: { setMicrophoneEnabled: ReturnType<typeof vi.fn> };
    }) {
      return mockRoom.localParticipant.setMicrophoneEnabled.mock.calls.map(
        ([enabled]) => enabled
      );
    }

    it("stops the captured track and rejects promptly when the session ends while capture is pending", async () => {
      const { connection, eventHandlers, mockRoom } =
        await createConnectedConnection();
      connection.onDisconnect(vi.fn());

      const newMockTrack = {
        mediaStreamTrack: { id: "new-track", kind: "audio" },
        stop: vi.fn(),
      };
      let resolveCapture!: (track: unknown) => void;
      const capturePromise = new Promise<unknown>(resolve => {
        resolveCapture = resolve;
      });
      (
        createLocalAudioTrack as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => capturePromise);

      const switchPromise = connection.setAudioInputDevice("new-device-id");
      const micCallsBeforeEnd = microphoneEnabledCalls(mockRoom).length;

      connection.close();
      eventHandlers.get("disconnected")?.(DisconnectReason.CLIENT_INITIATED);
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => undefined);

      resolveCapture(newMockTrack);

      await expect(switchPromise).rejects.toThrow("room not connected");
      expect(newMockTrack.stop).toHaveBeenCalled();
      expect(mockRoom.localParticipant.publishTrack).not.toHaveBeenCalledWith(
        newMockTrack,
        expect.anything()
      );
      expect(microphoneEnabledCalls(mockRoom).length).toBe(micCallsBeforeEnd);
    });

    it("stops the captured track before the disconnected event when the session ends while capture is pending", async () => {
      const { connection, mockRoom } = await createConnectedConnection();
      connection.onDisconnect(vi.fn());

      const newMockTrack = {
        mediaStreamTrack: { id: "new-track", kind: "audio" },
        stop: vi.fn(),
      };
      let resolveCapture!: (track: unknown) => void;
      const capturePromise = new Promise<unknown>(resolve => {
        resolveCapture = resolve;
      });
      (
        createLocalAudioTrack as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => capturePromise);

      const switchPromise = connection.setAudioInputDevice("new-device-id");
      const micCallsBeforeEnd = microphoneEnabledCalls(mockRoom).length;

      // No disconnected event: only the synchronous isConnected update in
      // close() can stop the pending switch before capture resolves.
      connection.close();
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => undefined);

      resolveCapture(newMockTrack);

      await expect(switchPromise).rejects.toThrow("room not connected");
      expect(newMockTrack.stop).toHaveBeenCalled();
      expect(mockRoom.localParticipant.publishTrack).not.toHaveBeenCalledWith(
        newMockTrack,
        expect.anything()
      );
      expect(microphoneEnabledCalls(mockRoom).length).toBe(micCallsBeforeEnd);
    });

    it("stops the captured track without recovering the default mic on a muted session", async () => {
      const { connection, eventHandlers, mockRoom } =
        await createConnectedConnection();
      connection.onDisconnect(vi.fn());

      await connection.input.setMuted(true);

      const newMockTrack = {
        mediaStreamTrack: { id: "new-track", kind: "audio" },
        mute: vi.fn(() => Promise.resolve()),
        stop: vi.fn(),
      };
      let resolveCapture!: (track: unknown) => void;
      const capturePromise = new Promise<unknown>(resolve => {
        resolveCapture = resolve;
      });
      (
        createLocalAudioTrack as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => capturePromise);

      const switchPromise = connection.setAudioInputDevice("new-device-id");
      const micCallsBeforeEnd = microphoneEnabledCalls(mockRoom).length;

      connection.close();
      eventHandlers.get("disconnected")?.(DisconnectReason.CLIENT_INITIATED);
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => undefined);

      resolveCapture(newMockTrack);

      await expect(switchPromise).rejects.toThrow("room not connected");
      expect(newMockTrack.stop).toHaveBeenCalled();
      expect(mockRoom.localParticipant.publishTrack).not.toHaveBeenCalled();
      expect(microphoneEnabledCalls(mockRoom).length).toBe(micCallsBeforeEnd);
      expect(connection.input.isMuted()).toBe(true);
    });

    it("does not publish or recover when the session ends while the old track is being unpublished", async () => {
      const { connection, eventHandlers, mockRoom } =
        await createConnectedConnection();
      connection.onDisconnect(vi.fn());

      const oldMockTrack = {
        mediaStreamTrack: { id: "old-track", kind: "audio" },
        stop: vi.fn(),
      };
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => ({ track: oldMockTrack }));

      let resolveUnpublish!: () => void;
      const unpublishPromise = new Promise<void>(resolve => {
        resolveUnpublish = resolve;
      });
      (
        mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => unpublishPromise);

      const newMockTrack = {
        mediaStreamTrack: { id: "new-track", kind: "audio" },
        stop: vi.fn(),
      };
      (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        newMockTrack
      );

      const switchPromise = connection.setAudioInputDevice("selected-mic-id");
      await vi.waitFor(() =>
        expect(mockRoom.localParticipant.unpublishTrack).toHaveBeenCalledWith(
          oldMockTrack
        )
      );
      const micCallsBeforeEnd = microphoneEnabledCalls(mockRoom).length;

      connection.close();
      eventHandlers.get("disconnected")?.(DisconnectReason.CLIENT_INITIATED);
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => undefined);

      resolveUnpublish();

      await expect(switchPromise).rejects.toThrow("room not connected");
      expect(mockRoom.localParticipant.publishTrack).not.toHaveBeenCalled();
      expect(newMockTrack.stop).toHaveBeenCalled();
      expect(microphoneEnabledCalls(mockRoom).length).toBe(micCallsBeforeEnd);
    });

    it("keeps a muted session muted when it ends while the old track is being unpublished", async () => {
      const { connection, eventHandlers, mockRoom } =
        await createConnectedConnection();
      connection.onDisconnect(vi.fn());

      await connection.input.setMuted(true);

      const oldMockTrack = {
        mediaStreamTrack: { id: "old-track", kind: "audio" },
        mute: vi.fn(() => Promise.resolve()),
        unmute: vi.fn(() => Promise.resolve()),
        stop: vi.fn(),
      };
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => ({ track: oldMockTrack }));

      let resolveUnpublish!: () => void;
      const unpublishPromise = new Promise<void>(resolve => {
        resolveUnpublish = resolve;
      });
      (
        mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => unpublishPromise);

      const newMockTrack = {
        mediaStreamTrack: { id: "new-track", kind: "audio" },
        mute: vi.fn(() => Promise.resolve()),
        stop: vi.fn(),
      };
      (createLocalAudioTrack as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        newMockTrack
      );

      const switchPromise = connection.setAudioInputDevice("selected-mic-id");
      await vi.waitFor(() =>
        expect(mockRoom.localParticipant.unpublishTrack).toHaveBeenCalledWith(
          oldMockTrack
        )
      );
      const micCallsBeforeEnd = microphoneEnabledCalls(mockRoom).length;

      connection.close();
      eventHandlers.get("disconnected")?.(DisconnectReason.CLIENT_INITIATED);
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => undefined);

      resolveUnpublish();

      await expect(switchPromise).rejects.toThrow("room not connected");
      // The mute runs before the pre-publish check, so a muted switch that
      // ends mid-swap still mutes the new track before releasing it.
      expect(newMockTrack.mute).toHaveBeenCalled();
      expect(mockRoom.localParticipant.publishTrack).not.toHaveBeenCalled();
      expect(newMockTrack.stop).toHaveBeenCalled();
      expect(microphoneEnabledCalls(mockRoom).length).toBe(micCallsBeforeEnd);
      expect(connection.input.isMuted()).toBe(true);
    });

    it("publishes the captured track when the session stays connected", async () => {
      const { connection, mockRoom } = await createConnectedConnection();

      const oldMockTrack = {
        mediaStreamTrack: { id: "old-track", kind: "audio" },
        stop: vi.fn(),
      };
      let micPublication: { track: unknown } | undefined = {
        track: oldMockTrack,
      };
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => micPublication);
      (
        mockRoom.localParticipant.unpublishTrack as ReturnType<typeof vi.fn>
      ).mockImplementation(() => {
        micPublication = undefined;
        return Promise.resolve();
      });

      const newMockTrack = {
        mediaStreamTrack: { id: "new-track", kind: "audio" },
        stop: vi.fn(),
      };
      let resolveCapture!: (track: unknown) => void;
      const capturePromise = new Promise<unknown>(resolve => {
        resolveCapture = resolve;
      });
      (
        createLocalAudioTrack as ReturnType<typeof vi.fn>
      ).mockImplementationOnce(() => capturePromise);

      const switchPromise = connection.setAudioInputDevice("selected-mic-id");
      resolveCapture(newMockTrack);
      await expect(switchPromise).resolves.toBeUndefined();

      expect(mockRoom.localParticipant.publishTrack).toHaveBeenCalledWith(
        newMockTrack,
        expect.objectContaining({ source: "microphone" })
      );
      expect(newMockTrack.stop).not.toHaveBeenCalled();

      connection.close();
    });
  });

  it("properly reports sent messages", async () => {
    const connection = await WebRTCConnection.create({
      conversationToken: "test-token",
      connectionType: "webrtc",
    });
    const message: PongEvent = {
      type: "pong",
      event_id: 1,
    };

    const listener = vi.fn();
    connection.onOutgoingMessage(listener);
    connection.sendMessage(message);
    connection.close();

    expect(listener).toHaveBeenCalledWith(message);
  });

  it.each([
    {
      name: "forwards configured workletPaths to the audio adapter",
      workletPaths: { rawAudioProcessor: "/vendor/raw-audio-processor.js" },
    },
    {
      name: "passes undefined to the audio adapter when none are configured",
      workletPaths: undefined,
    },
  ])("$name", async ({ workletPaths }) => {
    const mockRoom = new Room() as any;
    const handlers = new Map<string, (...args: any[]) => unknown>();

    (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: (...args: any[]) => unknown) => {
        handlers.set(event, callback);
        if (event === "connected") {
          queueMicrotask(callback as () => void);
        }
      }
    );
    (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
      (event: string, callback: () => void) => {
        if (event === "signalConnected") {
          queueMicrotask(callback);
        }
      }
    );

    const setupOutputAnalysis = vi.fn(() =>
      Promise.resolve({ volumeProvider: NO_VOLUME })
    );
    setWebRTCAudioAdapterFactory(() => ({
      attachRemoteTrack: vi.fn(() => Promise.resolve()),
      setupInputAnalysis: vi.fn(() => ({ volumeProvider: NO_VOLUME })),
      setupOutputAnalysis,
      setVolume: vi.fn(),
      setOutputDevice: vi.fn(() => Promise.resolve()),
      cleanup: vi.fn(),
    }));

    try {
      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
        ...(workletPaths ? { workletPaths } : {}),
      });

      const onTrackSubscribed = handlers.get("trackSubscribed");
      expect(onTrackSubscribed).toBeDefined();

      await onTrackSubscribed?.(
        { kind: "audio", mediaStreamTrack: { id: "agent-track" } },
        {},
        { identity: "agent-abc" }
      );

      expect(setupOutputAnalysis).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        expect.any(Function),
        workletPaths
      );

      connection.close();
    } finally {
      // Restore the default web adapter for any later test in this file.
      setWebRTCAudioAdapterFactory(() => new WebAudioAdapter());
    }
  });

  describe("avatar", () => {
    const agent = { identity: "agent_123", attributes: {} };
    const avatar = {
      identity: "avatar-anam",
      attributes: { "lk.publish_on_behalf": "agent_123" },
    };
    const unnamed = {
      identity: "avatar-other",
      attributes: { "lk.publish_on_behalf": "agent_123" },
    };
    const agentAudio = { kind: "audio", mediaStreamTrack: { id: "agent" } };
    const avatarAudio = { kind: "audio", mediaStreamTrack: { id: "avatar" } };
    const avatarVideo = { kind: "video", mediaStreamTrack: { id: "video" } };

    const createAdapter = () => ({
      attachRemoteTrack: vi.fn((_track: unknown) => Promise.resolve()),
      setupInputAnalysis: vi.fn(() => ({ volumeProvider: NO_VOLUME })),
      setupOutputAnalysis: vi.fn((_track: unknown) =>
        Promise.resolve({ volumeProvider: NO_VOLUME })
      ),
      setVolume: vi.fn(),
      setOutputDevice: vi.fn(() => Promise.resolve()),
      cleanup: vi.fn(),
    });

    let mockRoom: any;
    let handlers: Map<string, (...args: any[]) => any>;
    let adapter: ReturnType<typeof createAdapter>;
    let connection: WebRTCConnection;
    let videoTracks: unknown[];
    let modes: string[];

    const subscribe = (track: unknown, participant: unknown) =>
      handlers.get("trackSubscribed")?.(track, {}, participant);
    const unsubscribe = (track: unknown, participant: unknown) =>
      handlers.get("trackUnsubscribed")?.(track, {}, participant);
    const speakers = (...participants: unknown[]) =>
      handlers.get("activeSpeakersChanged")?.(participants);
    const capturedTracks = () =>
      adapter.setupOutputAnalysis.mock.calls.map(([track]) => track);

    beforeEach(async () => {
      mockRoom = new Room() as any;
      mockRoom.metadata = JSON.stringify({
        avatar: { participant_identity: avatar.identity },
      });
      handlers = new Map();
      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: (...args: any[]) => any) => {
          handlers.set(event, callback);
          if (event === "connected") {
            queueMicrotask(callback);
          }
        }
      );
      (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "signalConnected") {
            queueMicrotask(callback);
          }
        }
      );
      adapter = createAdapter();
      setWebRTCAudioAdapterFactory(() => adapter);

      connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });
      videoTracks = [];
      onAvatarVideoTrack({ connection } as unknown as Conversation, track =>
        videoTracks.push(track)
      );
      modes = [];
      connection.onModeChange(mode => modes.push(mode));
      await subscribe(agentAudio, agent);
    });

    afterEach(() => {
      connection.close();
      delete mockRoom.metadata;
      setWebRTCAudioAdapterFactory(() => new WebAudioAdapter());
    });

    it("plays the avatar and shows its video", async () => {
      await subscribe(avatarVideo, avatar);
      await subscribe(avatarAudio, avatar);

      expect(videoTracks).toEqual([null, avatarVideo.mediaStreamTrack]);
      expect(adapter.attachRemoteTrack.mock.lastCall?.[0]).toBe(avatarAudio);
    });

    it("ignores a participant the room metadata does not name", async () => {
      await subscribe(avatarVideo, unnamed);
      await subscribe(avatarAudio, unnamed);

      expect(videoTracks).toEqual([null]);
      expect(adapter.attachRemoteTrack.mock.calls).toHaveLength(1);
    });

    it("keeps following the agent until the avatar speaks", async () => {
      await subscribe(avatarVideo, avatar);
      await subscribe(avatarAudio, avatar);
      await speakers(agent);

      expect(modes).toEqual(["speaking"]);
      expect(capturedTracks()).toEqual([agentAudio]);

      await speakers(avatar);

      expect(modes).toEqual(["speaking", "speaking"]);
      expect(capturedTracks()).toEqual([agentAudio, avatarAudio]);
    });

    it("falls back to the agent when the avatar leaves", async () => {
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);
      await subscribe(avatarVideo, avatar);
      await subscribe(avatarAudio, avatar);
      await speakers(avatar);

      unsubscribe(avatarAudio, avatar);
      unsubscribe(avatarVideo, avatar);
      handlers.get("participantDisconnected")?.(avatar);
      await speakers(agent);

      expect(videoTracks).toEqual([null, avatarVideo.mediaStreamTrack, null]);
      expect(onDisconnect).not.toHaveBeenCalled();
      expect(modes).toEqual(["speaking", "listening", "speaking"]);
      expect(capturedTracks()).toEqual([agentAudio, avatarAudio, agentAudio]);
    });

    it("starts no capture for tracks that drop after close", async () => {
      await subscribe(avatarAudio, avatar);
      await speakers(avatar);

      connection.close();
      unsubscribe(avatarAudio, avatar);
      unsubscribe(agentAudio, agent);
      handlers.get("participantDisconnected")?.(avatar);

      expect(capturedTracks()).toEqual([agentAudio, avatarAudio]);
    });

    describe("output media stream", () => {
      class FakeMediaStream extends EventTarget {
        private readonly tracks: FakeTrack[] = [];
        getAudioTracks() {
          return [...this.tracks];
        }
        addTrack(track: FakeTrack) {
          this.tracks.push(track);
        }
        removeTrack(track: FakeTrack) {
          this.tracks.splice(this.tracks.indexOf(track), 1);
        }
      }
      class FakeTrackEvent extends Event {
        readonly track: FakeTrack;
        constructor(type: string, init: { track: FakeTrack }) {
          super(type);
          this.track = init.track;
        }
      }
      type FakeTrack = { id: string; stop: ReturnType<typeof vi.fn> };
      const sources = [agentAudio, avatarAudio].map(
        ({ mediaStreamTrack }) => mediaStreamTrack as Record<string, unknown>
      );

      beforeEach(() => {
        vi.stubGlobal("MediaStream", FakeMediaStream);
        vi.stubGlobal("MediaStreamTrackEvent", FakeTrackEvent);
        for (const source of sources) {
          source.clone = vi.fn(() => ({ id: source.id, stop: vi.fn() }));
        }
      });

      afterEach(() => {
        vi.unstubAllGlobals();
        for (const source of sources) delete source.clone;
      });

      const getStream = () =>
        connection.output.getMediaStream?.() as unknown as FakeMediaStream;
      const ids = (stream: FakeMediaStream) =>
        stream.getAudioTracks().map(track => track.id);

      it("holds a clone of the agent's track and keeps one stream for the session", () => {
        const stream = getStream();

        expect(ids(stream)).toEqual(["agent"]);
        expect(stream.getAudioTracks()[0]).not.toBe(
          agentAudio.mediaStreamTrack
        );
        expect(getStream()).toBe(stream);
      });

      it("follows the voice to the avatar and back, with track events", async () => {
        const stream = getStream();
        const [agentClone] = stream.getAudioTracks();
        const events: string[] = [];
        const record = (event: Event) =>
          events.push(`${event.type}:${(event as FakeTrackEvent).track.id}`);
        stream.addEventListener("addtrack", record);
        stream.addEventListener("removetrack", record);

        await subscribe(avatarAudio, avatar);
        await speakers(avatar);
        expect(ids(stream)).toEqual(["avatar"]);
        expect(agentClone?.stop).toHaveBeenCalledOnce();

        // The voice falls back to the agent as soon as the avatar drops
        unsubscribe(avatarAudio, avatar);
        expect(ids(stream)).toEqual(["agent"]);

        expect(events).toEqual([
          "removetrack:agent",
          "addtrack:avatar",
          "removetrack:avatar",
          "addtrack:agent",
        ]);
      });

      it("picks up the track when requested before the agent speaks", async () => {
        connection.close();
        connection = await WebRTCConnection.create({
          conversationToken: "test-token",
          connectionType: "webrtc",
        });
        const stream = getStream();
        expect(ids(stream)).toEqual([]);

        await subscribe(agentAudio, agent);

        expect(ids(stream)).toEqual(["agent"]);
      });

      it("ends the stream on close", () => {
        const stream = getStream();
        const [clone] = stream.getAudioTracks();

        connection.close();

        expect(ids(stream)).toEqual([]);
        expect(clone?.stop).toHaveBeenCalledOnce();
        expect(connection.output.getMediaStream?.()).toBeUndefined();
      });

      it("shares the track where clone() is not implemented", async () => {
        const source = agentAudio.mediaStreamTrack as Record<string, unknown>;
        source.clone = vi.fn(() => {
          throw new Error("Not implemented.");
        });
        source.stop = vi.fn();
        connection.close();
        connection = await WebRTCConnection.create({
          conversationToken: "test-token",
          connectionType: "webrtc",
        });
        const stream = getStream();

        await subscribe(agentAudio, agent);
        expect(stream.getAudioTracks()).toEqual([source]);

        connection.close();
        expect(stream.getAudioTracks()).toEqual([]);
        expect(source.stop).not.toHaveBeenCalled();
        delete source.stop;
      });

      it("returns undefined where MediaStream is missing", () => {
        vi.stubGlobal("MediaStream", undefined);

        expect(connection.output.getMediaStream?.()).toBeUndefined();
      });
    });
  });

  describe("conversation initiation payload", () => {
    let mockRoom: any;

    beforeEach(() => {
      mockRoom = new Room() as any;

      (mockRoom.once as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "signalConnected") {
            queueMicrotask(callback);
          }
        }
      );
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockReturnValue(undefined);
    });

    it("fails setup when the initiation payload cannot be published", async () => {
      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "connected") {
            queueMicrotask(callback);
          }
        }
      );
      (
        mockRoom.localParticipant.publishData as ReturnType<typeof vi.fn>
      ).mockRejectedValueOnce(new Error("publish failed"));

      await expect(
        WebRTCConnection.create({
          conversationToken: "test-token",
          connectionType: "webrtc",
        })
      ).rejects.toThrow("publish failed");

      // create()'s catch must tear the room down so the caller does not keep
      // a live room and microphone for a conversation that never started.
      expect(mockRoom.disconnect).toHaveBeenCalled();
    });

    it("fails setup when the room disconnects before the payload is sent", async () => {
      let connectionStateChanged: ((state: string) => void) | undefined;

      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: (state?: unknown) => void) => {
          if (event === "connected") {
            queueMicrotask(callback);
          }
          if (event === "connectionStateChanged") {
            connectionStateChanged = callback as (state: string) => void;
          }
        }
      );

      // create() reads the microphone publication immediately before sending
      // the initiation payload, so dropping the room here lands the
      // connection in the state the send has to reject on.
      (
        mockRoom.localParticipant.getTrackPublication as ReturnType<
          typeof vi.fn
        >
      ).mockImplementation(() => {
        connectionStateChanged?.("disconnected");
        return undefined;
      });

      await expect(
        WebRTCConnection.create({
          conversationToken: "test-token",
          connectionType: "webrtc",
        })
      ).rejects.toThrow("room not connected");

      expect(mockRoom.localParticipant.publishData).not.toHaveBeenCalled();
    });

    it("keeps mid-session sends best effort when publishing fails", async () => {
      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "connected") {
            queueMicrotask(callback);
          }
        }
      );

      const connection = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });

      (
        mockRoom.localParticipant.publishData as ReturnType<typeof vi.fn>
      ).mockRejectedValueOnce(new Error("publish failed"));

      const message: PongEvent = { type: "pong", event_id: 1 };
      await expect(connection.sendMessage(message)).resolves.toBeUndefined();

      connection.close();
    });

    // Opting in is module-wide and can't be undone, so this runs last.
    it("asks for avatar video only once the app opts in", async () => {
      (mockRoom.on as ReturnType<typeof vi.fn>).mockImplementation(
        (event: string, callback: () => void) => {
          if (event === "connected") {
            queueMicrotask(callback);
          }
        }
      );
      const publishedPayload = () => {
        const [data] = (
          mockRoom.localParticipant.publishData as ReturnType<typeof vi.fn>
        ).mock.calls.at(-1) as [Uint8Array];
        return JSON.parse(new TextDecoder().decode(data));
      };

      const before = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });
      expect(publishedPayload()).not.toHaveProperty("avatar_video");
      before.close();

      enableAvatarVideo();

      const after = await WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
      });
      expect(publishedPayload()).toMatchObject({
        type: "conversation_initiation_client_data",
        avatar_video: true,
      });
      after.close();
    });
  });

  describe("waiting for the agent to join", () => {
    type Handler = (...args: unknown[]) => void;
    let mockRoom: any;
    let handlers: Map<string, Handler>;

    beforeEach(() => {
      mockRoom = new Room() as any;
      handlers = new Map();
      mockRoom.remoteParticipants.clear();
      mockRoom.on.mockImplementation((event: string, callback: Handler) => {
        handlers.set(event, callback);
        if (event === "connected") queueMicrotask(() => callback());
      });
      mockRoom.once.mockImplementation((event: string, callback: Handler) => {
        if (event === "signalConnected") queueMicrotask(() => callback());
      });
      mockRoom.localParticipant.getTrackPublication.mockReturnValue(undefined);
    });

    afterEach(() => {
      vi.useRealTimers();
      mockRoom.remoteParticipants.set("agent-test", {
        identity: "agent-test",
      });
    });

    const create = (webRtc?: { waitForAgent?: boolean }) =>
      WebRTCConnection.create({
        conversationToken: "test-token",
        connectionType: "webrtc",
        webRtc,
      });

    it("does not send initiation data until the agent joins", async () => {
      const connection = create();

      await vi.waitFor(() =>
        expect(handlers.has("participantConnected")).toBe(true)
      );
      handlers.get("participantConnected")?.({ identity: "user-1" });
      await Promise.resolve();
      expect(mockRoom.localParticipant.publishData).not.toHaveBeenCalled();

      handlers.get("participantConnected")?.({ identity: "agent-1" });
      (await connection).close();
      expect(mockRoom.localParticipant.publishData).toHaveBeenCalledOnce();
    });

    it("sends immediately when the agent is already in the room", async () => {
      mockRoom.remoteParticipants.set("agent-1", { identity: "agent-1" });

      (await create()).close();
      expect(mockRoom.localParticipant.publishData).toHaveBeenCalledOnce();
    });

    it("sends immediately when waitForAgent is false", async () => {
      (await create({ waitForAgent: false })).close();
      expect(mockRoom.localParticipant.publishData).toHaveBeenCalledOnce();
    });

    it("rejects when the agent does not join in time", async () => {
      vi.useFakeTimers();
      const result = expect(create()).rejects.toThrow(
        "Timeout waiting for agent to join the room"
      );
      await vi.advanceTimersByTimeAsync(30_000);
      await result;
      expect(mockRoom.localParticipant.publishData).not.toHaveBeenCalled();
    });

    it("rejects when the room disconnected before the wait started", async () => {
      mockRoom.state = "disconnected";
      try {
        await expect(create()).rejects.toThrow(
          "Disconnected while waiting for agent to join"
        );
      } finally {
        delete mockRoom.state;
      }
    });

    it("releases audio resources when the wait fails", async () => {
      const cleanup = vi.fn();
      const track = { mediaStreamTrack: { id: "mic", kind: "audio" } };
      mockRoom.localParticipant.getTrackPublication.mockReturnValue({ track });
      const spy = vi
        .spyOn(WebRTCConnection.prototype as any, "setupInputAnalyser")
        .mockImplementation(function (this: any) {
          this.audioAdapter = { cleanup };
        });
      vi.useFakeTimers();
      try {
        const result = expect(create()).rejects.toThrow("Timeout");
        await vi.advanceTimersByTimeAsync(30_000);
        await result;
        expect(cleanup).toHaveBeenCalledOnce();
      } finally {
        spy.mockRestore();
      }
    });

    it("rejects when the room disconnects while waiting", async () => {
      const result = expect(create()).rejects.toThrow(
        "Disconnected while waiting for agent to join"
      );
      await vi.waitFor(() =>
        expect(handlers.has("participantConnected")).toBe(true)
      );
      handlers.get("disconnected")?.();
      await result;
    });
  });
});
