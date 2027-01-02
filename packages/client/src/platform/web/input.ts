import { loadRawAudioProcessor } from "./rawAudioProcessor.generated.js";
import type { FormatConfig } from "../../utils/BaseConnection.js";
import { isIosDevice } from "./compatibility.js";
import type { AudioWorkletConfig } from "../../BaseConversation.js";
import { addLibsamplerateModule } from "./addLibsamplerateModule.js";
import { disconnectAudioNode } from "./disconnectAudioNode.js";
import { waitForResampler } from "./waitForResampler.js";
import {
  DEFAULT_INPUT_CHUNK_DURATION_MS,
  type InputController,
  type InputDeviceConfig,
  type InputConfig,
  type InputEventTarget,
  type InputListener,
  type InputMessageEvent,
} from "../../InputController.js";
import {
  createAnalyserVolumeProvider,
  type VolumeProvider,
} from "./volumeProvider.js";

const defaultConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  // Automatic gain control helps maintain a steady volume level with microphones: https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackSettings/autoGainControl
  autoGainControl: true,
  // Mono audio for better echo cancellation
  channelCount: { ideal: 1 },
};

// iOS only lets a stalled context resume during a user gesture
const RECOVERY_EVENTS = ["touchend", "click", "keydown"] as const;
const RECENT_MUTE_WINDOW_MS = 1000;
const MAX_AUTOMATIC_REOPENS = 3;
const STABLE_TRACK_MS = 3000;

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
  }: MediaDeviceInputConfig): Promise<MediaDeviceInput> {
    let context: AudioContext | null = null;
    let inputStream: MediaStream | null = null;

    try {
      const options: MediaTrackConstraints = {
        sampleRate: { ideal: sampleRate },
        ...defaultConstraints,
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

      const constraints = { voiceIsolation: true, ...options };
      inputStream = await navigator.mediaDevices.getUserMedia({
        audio: constraints,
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
    this.context.addEventListener("statechange", this.handleStateChange);
    navigator.mediaDevices.addEventListener(
      "devicechange",
      this.handleDeviceChange
    );
    this.watchTrack();
    this.handleStateChange();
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

  private recoverOnGesture = false;
  private reportedFailure: string | null = null;
  private awaitingSound = false;
  private reopenOwed = false;
  private retryOnDeviceChange = false;
  private reopensLeft = MAX_AUTOMATIC_REOPENS;
  private trackStartedAt = 0;
  private mutedAt = 0;
  private keepMute = false;

  private isTrackLost(): boolean {
    const [track] = this.inputStream.getAudioTracks();
    return !this.keepMute && (track?.muted || track?.readyState === "ended");
  }

  private isMuteOld(): boolean {
    const [track] = this.inputStream.getAudioTracks();
    const age = performance.now() - this.mutedAt;
    return track?.muted && age > RECENT_MUTE_WINDOW_MS;
  }

  private isReopenDue(): boolean {
    const [track] = this.inputStream.getAudioTracks();
    return this.reopenOwed && track?.readyState === "ended";
  }

  private cancelReopens() {
    this.reopenOwed = false;
    this.retryOnDeviceChange = false;
  }

  private runOwedReopen() {
    if (this.reopenOwed) {
      void this.recover();
    }
  }

  private watchTrack() {
    const [track] = this.inputStream.getAudioTracks();
    this.trackStartedAt = performance.now();
    this.mutedAt = this.trackStartedAt;
    this.keepMute = false;
    if (track?.muted) {
      this.cancelReopens();
    }
    track?.addEventListener("mute", this.handleTrackMute);
    track?.addEventListener("unmute", this.handleTrackUnmute);
    track?.addEventListener("ended", this.handleTrackEnded);
  }

  private unwatchTrack() {
    const [track] = this.inputStream.getAudioTracks();
    track?.removeEventListener("mute", this.handleTrackMute);
    track?.removeEventListener("unmute", this.handleTrackUnmute);
    track?.removeEventListener("ended", this.handleTrackEnded);
  }

  private readonly handleStateChange = () => {
    if (this.context.state !== "running" && this.context.state !== "closed") {
      void this.context.resume().catch(() => {});
      if (!this.recoverOnGesture) {
        this.keepMute = this.isMuteOld();
      }
      this.setRecoverOnGesture(true);
    }
    this.updateRecovery();
  };

  private readonly handleTrackMute = () => {
    this.mutedAt = performance.now();
    this.keepMute = false;
    this.reportedFailure = null;
    this.cancelReopens();
  };

  private readonly handleTrackUnmute = () => {
    this.keepMute = false;
    this.updateRecovery();
  };

  private readonly handleTrackEnded = () => {
    const muteOld = this.isMuteOld();
    if (!this.recoverOnGesture) {
      this.keepMute = muteOld;
    }

    if (this.keepMute) {
      if (!this.settingInput && this.permissions.state !== "denied") {
        this.onError("Input device was lost while muted and was not reopened");
      }
      return;
    }

    this.setRecoverOnGesture(true);

    // Reopening can lift a mute, and a reopened track that ends before any sound would retry forever.
    if (!muteOld && !this.awaitingSound) {
      if (performance.now() - this.trackStartedAt > STABLE_TRACK_MS) {
        this.reopensLeft = MAX_AUTOMATIC_REOPENS;
      }
      this.awaitingSound = true;
      this.retryOnDeviceChange = true;
      this.reopenOwed = this.reopensLeft > 0;
      this.addListener(this.handleSound);
      this.reportedFailure = null;
    }
    this.runOwedReopen();
  };

  private readonly handleDeviceChange = () => {
    if (this.retryOnDeviceChange && this.reopensLeft > 0) {
      this.reopenOwed = true;
      this.runOwedReopen();
    }
  };

  private readonly handleSound = (event: InputMessageEvent) => {
    const [, volume] = event.data;
    if (volume > 0 && !this.isTrackLost()) {
      this.awaitingSound = false;
      this.cancelReopens();
      this.removeListener(this.handleSound);
      this.updateRecovery();
    }
  };

  private readonly updateRecovery = () => {
    const trackLost = this.isTrackLost();
    if (!trackLost && !this.awaitingSound) {
      this.reportedFailure = null;
    }
    // A mute alone never starts recovery, because the user may have chosen it in the browser.
    if (
      this.context.state === "closed" ||
      (this.context.state === "running" && !trackLost)
    ) {
      this.setRecoverOnGesture(false);
    }
  };

  private setRecoverOnGesture(enabled: boolean) {
    if (enabled === this.recoverOnGesture) {
      return;
    }
    this.recoverOnGesture = enabled;
    for (const event of RECOVERY_EVENTS) {
      if (enabled) {
        document.addEventListener(event, this.recover, true);
      } else {
        document.removeEventListener(event, this.recover, true);
      }
    }
  }

  private readonly recover = async (event?: Event) => {
    if (this.context.state !== "running") {
      await this.context.resume().catch(() => {});
    }

    // Reopening the mic can show a permission prompt, so typing must not do it.
    if (event?.type === "keydown") {
      return;
    }

    // One tap fires touchend and click, so check after the await, right before the swap.
    if (
      this.closed ||
      this.settingInput ||
      this.permissions.state === "denied" ||
      !this.isTrackLost() ||
      (!event && !this.isReopenDue())
    ) {
      return;
    }

    this.reopenOwed = false;
    this.reopensLeft = event ? MAX_AUTOMATIC_REOPENS : this.reopensLeft - 1;
    try {
      await this.resetDevice();
    } catch (error) {
      const { name } = error as Error;
      if (!this.closed && name !== this.reportedFailure) {
        this.reportedFailure = name;
        this.onError("Failed to recover input device:", error);
      }
      this.runOwedReopen();
    }
  };

  private forgetInputStreamAndSource() {
    this.unwatchTrack();
    for (const track of this.inputStream.getTracks()) {
      track.stop();
    }
    this.mediaStreamSource.disconnect();
  }

  private closed = false;
  public async close() {
    this.closed = true;
    this.context.removeEventListener("statechange", this.handleStateChange);
    navigator.mediaDevices.removeEventListener(
      "devicechange",
      this.handleDeviceChange
    );
    this.setRecoverOnGesture(false);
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
    while (this.pendingReset) {
      await this.pendingReset.catch(() => {});
      if (this.closed) return;
    }

    // Reject before try so an overlapping call does not reach onError.
    this.assertNotSettingInput();

    try {
      await this.swapDevice(config);
      this.reopensLeft = MAX_AUTOMATIC_REOPENS;
    } catch (error) {
      this.onError("Failed to switch input device:", error);
      this.runOwedReopen();
      throw error;
    }
  }

  private assertNotSettingInput() {
    if (this.settingInput) {
      throw new Error("Input device is already being set");
    }
  }

  private async swapDevice(config?: InputDeviceConfig): Promise<void> {
    // Reject before try so this call cannot clear another switch's guard.
    this.assertNotSettingInput();
    this.settingInput = true;

    try {
      // Extract inputDeviceId from config
      const inputDeviceId = config?.inputDeviceId;

      // Note: sampleRate, format, inputChunkDurationMs, and
      // preferHeadphonesForIosDevices cannot be changed on an existing input
      // (would require recreating the AudioContext). These options are only used
      // during initial MediaDeviceInput.create()

      // Create new constraints with the specified device or use default
      const options: MediaTrackConstraints = {
        ...defaultConstraints,
      };

      if (inputDeviceId) {
        options.deviceId =
          MediaDeviceInput.getDeviceIdConstraint(inputDeviceId);
      }
      // If inputDeviceId is undefined, don't set deviceId constraint - browser uses default

      const constraints = { voiceIsolation: true, ...options };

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

      // A new track can arrive already muted, and then no mute event fires.
      this.watchTrack();
      this.updateRecovery();
    } finally {
      this.settingInput = false;
    }
  }

  private pendingReset: Promise<void> | null = null;

  private resetDevice(): Promise<void> {
    this.pendingReset = this.reopenLostDevice().finally(() => {
      this.pendingReset = null;
    });
    return this.pendingReset;
  }

  private async reopenLostDevice(): Promise<void> {
    const [track] = this.inputStream.getAudioTracks();
    const { deviceId } = track?.getSettings() ?? {};
    try {
      await this.swapDevice({ inputDeviceId: deviceId });
    } catch (error) {
      const unplugged = (error as Error).name === "OverconstrainedError";
      if (!unplugged || this.closed) {
        throw error;
      }
      await this.swapDevice();
    }
  }

  private handlePermissionsChange = () => {
    if (this.permissions.state === "denied") {
      this.onError("Microphone permission denied");
      // TODO: Tell the user to grant permission in some other way
    } else if (!this.settingInput) {
      // Let's try to reset the input device, but only if we're not already in the process of setting it
      this.resetDevice().catch(error => {
        this.onError(
          "Failed to reset input device after permission change:",
          error
        );
        this.runOwedReopen();
      });
    }
  };
}
