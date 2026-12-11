import { loadRawAudioProcessor } from "./rawAudioProcessor.generated.js";
import type { FormatConfig } from "../../utils/BaseConnection.js";
import { isIosDevice } from "./compatibility.js";
import type { AudioWorkletConfig } from "../../BaseConversation.js";
import { addLibsamplerateModule } from "./addLibsamplerateModule.js";
import { disconnectAudioNode } from "./disconnectAudioNode.js";
import { waitForResampler } from "./waitForResampler.js";
import {
  DEFAULT_INPUT_CHUNK_DURATION_MS,
  resolveAudioProcessing,
  type AudioProcessingConfig,
  type InputController,
  type InputDeviceConfig,
  type InputConfig,
  type InputEventTarget,
  type InputListener,
} from "../../InputController.js";
import {
  createAnalyserVolumeProvider,
  type VolumeProvider,
} from "./volumeProvider.js";

function processingConstraints(
  processing: Required<AudioProcessingConfig>
): MediaTrackConstraints {
  return {
    // echoCancellation, noiseSuppression and autoGainControl, as configured
    ...processing,
    // Mono audio for better echo cancellation
    channelCount: { ideal: 1 },
  };
}

/** Voice isolation is noise suppression too, so it follows that setting. */
function withVoiceIsolation(
  constraints: MediaTrackConstraints,
  processing: Required<AudioProcessingConfig>
) {
  return { voiceIsolation: processing.noiseSuppression, ...constraints };
}

export type MediaDeviceInputConfig = FormatConfig &
  InputConfig &
  AudioWorkletConfig;

export class MediaDeviceInput implements InputController, InputEventTarget {
  public static async create({
    sampleRate,
    format,
    preferHeadphonesForIosDevices,
    inputDeviceId,
    workletPaths,
    libsampleratePath,
    onError,
    inputChunkDurationMs = DEFAULT_INPUT_CHUNK_DURATION_MS,
    echoCancellation,
    noiseSuppression,
    autoGainControl,
  }: MediaDeviceInputConfig): Promise<MediaDeviceInput> {
    let context: AudioContext | null = null;
    let inputStream: MediaStream | null = null;
    const processing = resolveAudioProcessing({
      echoCancellation,
      noiseSuppression,
      autoGainControl,
    });

    try {
      const options: MediaTrackConstraints = {
        sampleRate: { ideal: sampleRate },
        ...processingConstraints(processing),
      };

      if (isIosDevice() && preferHeadphonesForIosDevices) {
        const availableDevices =
          await window.navigator.mediaDevices.enumerateDevices();
        const idealDevice = availableDevices.find(
          d =>
            // cautious to include "bluetooth" in the search
            // as might trigger bluetooth speakers
            d.kind === "audioinput" &&
            ["airpod", "headphone", "earphone"].find(keyword =>
              d.label.toLowerCase().includes(keyword)
            )
        );
        if (idealDevice) {
          options.deviceId = { ideal: idealDevice.deviceId };
        }
      }

      if (inputDeviceId) {
        options.deviceId =
          MediaDeviceInput.getDeviceIdConstraint(inputDeviceId);
      }

      const supportsSampleRateConstraint =
        navigator.mediaDevices.getSupportedConstraints().sampleRate;

      context = new window.AudioContext(
        supportsSampleRateConstraint ? { sampleRate } : {}
      );
      const analyser = context.createAnalyser();
      if (!supportsSampleRateConstraint) {
        await addLibsamplerateModule(context, libsampleratePath);
      }
      const worklet = await loadRawAudioProcessor(
        context,
        workletPaths?.rawAudioProcessor
      );

      inputStream = await navigator.mediaDevices.getUserMedia({
        audio: withVoiceIsolation(options, processing),
      });

      const source = context.createMediaStreamSource(inputStream);
      const resamplerReady =
        context.sampleRate !== sampleRate
          ? waitForResampler(worklet)
          : Promise.resolve();
      worklet.port.postMessage({
        type: "setFormat",
        format,
        sampleRate,
        chunkDurationMs: inputChunkDurationMs,
      });

      source.connect(analyser);
      analyser.connect(worklet);

      await Promise.all([context.resume(), resamplerReady]);

      const permissions = await navigator.permissions.query({
        name: "microphone",
      });
      return new MediaDeviceInput(
        context,
        analyser,
        worklet,
        inputStream,
        source,
        permissions,
        processing,
        onError
      );
    } catch (error) {
      inputStream?.getTracks().forEach(track => {
        track.stop();
      });
      context?.close();
      throw error;
    }
  }

  // Use { ideal } on iOS as a defensive measure - some iOS versions may not support { exact } for deviceId constraints
  private static getDeviceIdConstraint(
    deviceId?: string
  ): MediaTrackConstraints["deviceId"] {
    if (!deviceId) {
      return undefined;
    }
    return isIosDevice() ? { ideal: deviceId } : { exact: deviceId };
  }

  private muted = false;
  private readonly volumeProvider: VolumeProvider;

  private constructor(
    private readonly context: AudioContext,
    private readonly analyser: AnalyserNode,
    private readonly worklet: AudioWorkletNode,
    private inputStream: MediaStream,
    private mediaStreamSource: MediaStreamAudioSourceNode,
    private permissions: PermissionStatus,
    private readonly processing: Required<AudioProcessingConfig>,
    private onError: (
      message: string,
      context?: unknown
    ) => void = console.error
  ) {
    this.permissions.addEventListener("change", this.handlePermissionsChange);
    // Start the MessagePort to enable addEventListener to work
    // (required when using addEventListener instead of onmessage)
    this.worklet.port.start();
    this.volumeProvider = createAnalyserVolumeProvider(
      analyser,
      context.sampleRate
    );
  }

  public getAnalyser(): AnalyserNode {
    return this.analyser;
  }

  public getVolume(): number {
    if (this.muted) return 0;
    return this.volumeProvider.getVolume();
  }

  public getByteFrequencyData(buffer: Uint8Array<ArrayBuffer>): void {
    if (this.muted) {
      buffer.fill(0);
      return;
    }
    this.volumeProvider.getByteFrequencyData(buffer);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public addListener(listener: InputListener): void {
    this.worklet.port.addEventListener("message", listener);
  }

  public removeListener(listener: InputListener): void {
    this.worklet.port.removeEventListener("message", listener);
  }

  private forgetInputStreamAndSource() {
    for (const track of this.inputStream.getTracks()) {
      track.stop();
    }
    this.mediaStreamSource.disconnect();
  }

  private closed = false;
  public async close() {
    this.closed = true;
    this.forgetInputStreamAndSource();
    this.permissions.removeEventListener(
      "change",
      this.handlePermissionsChange
    );
    // The worklet is a sink, so it may have no outgoing connection.
    // Closing the port drops PCM listeners without removing ones callers own.
    disconnectAudioNode(this.worklet);
    disconnectAudioNode(this.analyser);
    this.worklet.port.close();
    await this.context.close();
  }

  public async setMuted(isMuted: boolean): Promise<void> {
    this.muted = isMuted;
    this.worklet.port.postMessage({ type: "setMuted", isMuted });
  }

  private settingInput: boolean = false;
  public async setDevice(
    config?: Partial<FormatConfig> & InputDeviceConfig
  ): Promise<void> {
    try {
      if (this.settingInput) {
        throw new Error("Input device is already being set");
      }
      this.settingInput = true;

      // Extract inputDeviceId from config
      const inputDeviceId = config?.inputDeviceId;

      // Note: sampleRate, format, inputChunkDurationMs, and
      // preferHeadphonesForIosDevices cannot be changed on an existing input
      // (would require recreating the AudioContext). These options are only used
      // during initial MediaDeviceInput.create()

      // Create new constraints with the specified device or use default
      const options = processingConstraints(this.processing);

      if (inputDeviceId) {
        options.deviceId =
          MediaDeviceInput.getDeviceIdConstraint(inputDeviceId);
      }
      // If inputDeviceId is undefined, don't set deviceId constraint - browser uses default

      const constraints = withVoiceIsolation(options, this.processing);

      // Get new media stream with the specified device before forgetting the old one
      // this prevents unintended interruption of the audio stream in case the new stream isn't obtained
      const newInputStream = await navigator.mediaDevices.getUserMedia({
        audio: constraints,
      });

      // close() ran while waiting for the new stream, so nothing would stop it.
      if (this.closed) {
        for (const track of newInputStream.getTracks()) {
          track.stop();
        }
        return;
      }

      this.forgetInputStreamAndSource();

      // Replace the stream and create new source
      this.inputStream = newInputStream;
      this.mediaStreamSource =
        this.context.createMediaStreamSource(newInputStream);

      // Reconnect the audio graph
      this.mediaStreamSource.connect(this.analyser);
    } catch (error) {
      this.onError("Failed to switch input device:", error);
      throw error;
    } finally {
      this.settingInput = false;
    }
  }

  private handlePermissionsChange = () => {
    if (this.permissions.state === "denied") {
      this.onError("Microphone permission denied");
      // TODO: Tell the user to grant permission in some other way
    } else if (!this.settingInput) {
      // Let's try to reset the input device, but only if we're not already in the process of setting it
      const [track] = this.inputStream.getAudioTracks();
      const { deviceId } = track?.getSettings() ?? {};
      this.setDevice({ inputDeviceId: deviceId }).catch(error => {
        this.onError(
          "Failed to reset input device after permission change:",
          error
        );
      });
    }
  };
}
