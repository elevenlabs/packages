import { loadAudioConcatProcessor } from "./audioConcatProcessor.generated.js";
import type { FormatConfig } from "../../utils/BaseConnection.js";
import type { AudioWorkletConfig } from "../../BaseConversation.js";
import { addLibsamplerateModule } from "./addLibsamplerateModule.js";
import { disconnectAudioNode } from "./disconnectAudioNode.js";
import type {
  OutputChunkMetadata,
  OutputController,
  OutputDeviceConfig,
  OutputConfig,
  PlaybackEventTarget,
  PlaybackListener,
  PlaybackStateEvent,
} from "../../OutputController.js";
import {
  createAnalyserVolumeProvider,
  type VolumeProvider,
} from "./volumeProvider.js";
import { isIosDevice } from "./compatibility.js";
import { type ResamplerMessage, waitForResampler } from "./waitForResampler.js";

type WorkletMessage =
  | { type: "process"; finished: boolean; bufferSequence: number }
  | { type: "chunk_start"; chunkId: number }
  | ResamplerMessage;

/**
 * How long the agent's voice takes to fade out when the user interrupts it.
 * Long enough not to click, short enough that the agent stops talking over the
 * user.
 */
const INTERRUPT_FADE_MS = 150;

// iOS only lets a stalled context resume during a user gesture
const RESUME_EVENTS = ["touchend", "click", "keydown"] as const;

function maybePrimeIosPlayback({
  sampleRate,
  format,
  worklet,
  audioElement,
}: {
  sampleRate: number;
  format: FormatConfig["format"];
  worklet: AudioWorkletNode;
  audioElement: HTMLAudioElement;
}): void {
  if (!isIosDevice()) {
    return;
  }

  // ~100ms of silence is enough to flush the worklet → MediaStream → audio
  // element pipeline so iOS treats the element as "playing media" and won't
  // stall the first real audio chunk.
  const PRIME_DURATION_MS = 100;
  const primeFrameCount = Math.floor((sampleRate * PRIME_DURATION_MS) / 1000);
  // μ-law silence is 0xFF, not 0x00. The worklet decodes 0x00 to ~-32124
  // (near full-scale negative DC), which would emit a loud pop instead of
  // priming with silence. PCM silence is plain zero, so the zero-filled
  // Int16Array is correct as-is.
  const silentBuffer =
    format === "ulaw"
      ? new Uint8Array(primeFrameCount).fill(0xff)
      : new Int16Array(primeFrameCount);
  worklet.port.postMessage({
    type: "buffer",
    buffer: silentBuffer.buffer,
  });
  void audioElement.play().catch(() => {});
}

// A live destination track keeps the <audio> element in Chromium's pending
// activities after the session ends. Stop those tracks, then drop srcObject.
function releaseAudioElementStream(audioElement: HTMLAudioElement): void {
  const { srcObject } = audioElement;
  if (srcObject instanceof MediaStream) {
    for (const track of srcObject.getTracks()) {
      track.stop();
    }
  }
  audioElement.srcObject = null;
}

export type MediaDeviceOutputConfig = FormatConfig &
  OutputConfig &
  AudioWorkletConfig & {
    audioContext?: AudioContext;
  };

export class MediaDeviceOutput
  implements OutputController, PlaybackEventTarget
{
  public static async create({
    sampleRate,
    format,
    outputDeviceId,
    workletPaths,
    libsampleratePath,
    audioContext,
  }: MediaDeviceOutputConfig): Promise<MediaDeviceOutput> {
    let context: AudioContext | null = audioContext ?? null;
    let audioElement: HTMLAudioElement | null = null;
    try {
      // The microphone sampleRate constraint is unrelated to AudioContext.
      // Firefox reports it unsupported but still accepts the agent rate here,
      // which keeps resampling off the audio thread.
      if (!context) {
        try {
          context = new AudioContext({ sampleRate });
        } catch {
          context = new AudioContext({});
        }
      }

      const analyser = context.createAnalyser();
      const gain = context.createGain();

      // Always create an audio element for device switching capability
      audioElement = new Audio();
      audioElement.src = "";
      audioElement.load();
      audioElement.autoplay = true;
      audioElement.style.display = "none";

      document.body.appendChild(audioElement);

      // Create media stream destination to route audio to the element
      const destination = context.createMediaStreamDestination();
      audioElement.srcObject = destination.stream;

      gain.connect(analyser);
      analyser.connect(destination);

      const needsResampling = context.sampleRate !== sampleRate;
      if (needsResampling) {
        console.warn(
          `[ConversationalAI] Sample rate ${sampleRate} not available, resampling to ${context.sampleRate}`
        );
        await addLibsamplerateModule(context, libsampleratePath);
      }
      const worklet = await loadAudioConcatProcessor(
        context,
        workletPaths?.audioConcatProcessor
      );
      const resamplerReady = needsResampling
        ? waitForResampler(worklet)
        : Promise.resolve();
      worklet.port.postMessage({ type: "setFormat", format, sampleRate });
      worklet.connect(gain);

      await Promise.all([context.resume(), resamplerReady]);

      maybePrimeIosPlayback({ sampleRate, format, worklet, audioElement });

      // Set initial output device if provided
      if (outputDeviceId && audioElement.setSinkId) {
        await audioElement.setSinkId(outputDeviceId);
      }

      const newOutput = new MediaDeviceOutput(
        context,
        analyser,
        gain,
        worklet,
        audioElement
      );

      return newOutput;
    } catch (error) {
      // Setup can fail after the element is already pointing at the
      // destination stream. Release that stream before removing it.
      if (audioElement) {
        releaseAudioElementStream(audioElement);
        if (audioElement.parentNode) {
          audioElement.parentNode.removeChild(audioElement);
        }
        audioElement.pause();
      }
      if (context && context.state !== "closed") {
        await context.close();
      }

      throw error;
    }
  }

  // Resume only after an actual playback request. A backgrounded browser may
  // reject resume() until user activation; the next visibility change retries.
  private playbackPending = false;
  private lastBufferSequence = 0;
  private recoveryInFlight: Promise<void> | null = null;
  private closed = false;

  private readonly recoverPlayback = () => {
    if (
      this.closed ||
      !this.playbackPending ||
      (this.context.state !== "suspended" &&
        this.context.state !== "interrupted")
    ) {
      return;
    }
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }
    if (this.recoveryInFlight) return;
    this.recoveryInFlight = this.context
      .resume()
      .catch(() => {
        // Autoplay policy may require a later user gesture; do not spin on errors.
      })
      .finally(() => {
        this.recoveryInFlight = null;
      });
  };

  private volume = 1;
  private interrupted = false;
  private readonly listeners = new Set<PlaybackListener>();
  // Only the id goes to the audio thread
  private readonly chunkMetadata = new Map<number, OutputChunkMetadata>();
  private nextChunkId = 0;
  private interruptTimeout: ReturnType<typeof setTimeout> | null = null;
  private readonly volumeProvider: VolumeProvider;

  private constructor(
    private readonly context: AudioContext,
    private readonly analyser: AnalyserNode,
    private readonly gain: GainNode,
    private readonly worklet: AudioWorkletNode,
    private readonly audioElement: HTMLAudioElement
  ) {
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.recoverPlayback);
    }
    this.context.addEventListener("statechange", this.recoverPlayback);
    this.worklet.port.addEventListener("message", this.handleWorkletMessage);
    // Start the MessagePort to enable addEventListener to work
    // (required when using addEventListener instead of onmessage)
    this.worklet.port.start();
    this.volumeProvider = createAnalyserVolumeProvider(
      analyser,
      context.sampleRate
    );
    // iOS suspends the context or pauses the element, e.g. when the audio session changes
    this.context.addEventListener("statechange", this.handleStateChange);
    this.audioElement.addEventListener("pause", this.checkPlayback);
    this.audioElement.addEventListener("playing", this.checkPlayback);
    this.handleStateChange();
  }

  private resumeOnGesture = false;

  private readonly handleStateChange = () => {
    if (this.context.state !== "running" && this.context.state !== "closed") {
      this.resume();
    }
    this.checkPlayback();
  };

  // A blocked play() can fire pause again, so a paused element waits for a gesture
  private readonly checkPlayback = () => {
    this.setResumeOnGesture(
      this.context.state !== "closed" &&
        (this.context.state !== "running" || this.audioElement.paused)
    );
  };

  private readonly resume = () => {
    void this.context.resume().catch(() => {});
    void this.audioElement.play().catch(() => {});
  };

  private setResumeOnGesture(enabled: boolean) {
    if (enabled === this.resumeOnGesture || typeof document === "undefined") {
      return;
    }
    this.resumeOnGesture = enabled;
    for (const event of RESUME_EVENTS) {
      if (enabled) {
        document.addEventListener(event, this.resume, true);
      } else {
        document.removeEventListener(event, this.resume, true);
      }
    }
  }

  public getAnalyser(): AnalyserNode {
    return this.analyser;
  }

  public getVolume(): number {
    return this.volumeProvider.getVolume();
  }

  public getByteFrequencyData(buffer: Uint8Array<ArrayBuffer>): void {
    this.volumeProvider.getByteFrequencyData(buffer);
  }

  public addListener(listener: PlaybackListener): void {
    this.listeners.add(listener);
  }

  public removeListener(listener: PlaybackListener): void {
    this.listeners.delete(listener);
  }

  private readonly handleWorkletMessage = (
    event: MessageEvent<WorkletMessage>
  ) => {
    let playbackEvent: PlaybackStateEvent = event as PlaybackStateEvent;
    if (
      event.data.type === "process" &&
      event.data.finished &&
      event.data.bufferSequence === this.lastBufferSequence
    ) {
      // The worklet has consumed its queue; resuming the context alone does
      // not mean previously queued audio has finished playing.
      this.playbackPending = false;
    }
    if (event.data.type === "chunk_start") {
      const { chunkId } = event.data;
      const metadata = this.chunkMetadata.get(chunkId);
      // Chunks play in order, so earlier ids are done
      for (const id of this.chunkMetadata.keys()) {
        if (id > chunkId) break;
        this.chunkMetadata.delete(id);
      }
      if (!metadata) return;
      playbackEvent = new MessageEvent("message", {
        data: { type: "chunk_start", ...metadata },
      });
    }
    for (const listener of this.listeners) {
      listener(playbackEvent);
    }
  };

  public setVolume(volume: number): void {
    this.volume = volume;
    this.gain.gain.value = volume;
  }

  public playAudio(chunk: ArrayBuffer, metadata?: OutputChunkMetadata): void {
    // A running context can suspend after enqueue and before playback ends.
    this.playbackPending = true;
    this.recoverPlayback();
    this.gain.gain.cancelScheduledValues(this.context.currentTime);
    this.gain.gain.value = this.volume;
    if (this.interruptTimeout) {
      clearTimeout(this.interruptTimeout);
      this.interruptTimeout = null;
    }
    this.worklet.port.postMessage({ type: "clearInterrupted" });
    let chunkId: number | undefined;
    if (metadata) {
      chunkId = ++this.nextChunkId;
      this.chunkMetadata.set(chunkId, metadata);
    }
    this.worklet.port.postMessage({
      type: "buffer",
      buffer: chunk,
      chunkId,
      bufferSequence: ++this.lastBufferSequence,
    });
  }

  public interrupt(resetDuration = INTERRUPT_FADE_MS): void {
    this.interrupted = true;

    // Clear any existing timeout
    if (this.interruptTimeout) {
      clearTimeout(this.interruptTimeout);
      this.interruptTimeout = null;
    }

    // Send interrupt message to worklet to flush queued buffers
    this.worklet.port.postMessage({ type: "interrupt" });

    // Fade out from the current volume, starting now. A ramp starts at the
    // previous automation event, usually the volume set by the last
    // playAudio() call. Audio arrives ahead of playback, so without this
    // anchor most of the fade could already be in the past and the voice
    // would cut out at once. Read the volume before cancelling: some browsers
    // compute it from the schedule, and a second interrupt during the fade
    // would otherwise jump back to full volume.
    const now = this.context.currentTime;
    const currentGain = this.gain.gain.value;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(currentGain, now);
    this.gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + resetDuration / 1000
    );

    // After the fade completes, flush the queued audio and accept new audio.
    // Keep the gain down: the worklet keeps playing the old queue until the
    // flush message arrives, so restoring the volume here could let a few ms
    // of it through at full volume. playAudio() restores the volume.
    this.interruptTimeout = setTimeout(() => {
      this.interrupted = false;
      this.worklet.port.postMessage({ type: "clearInterrupted" });
      this.interruptTimeout = null;
    }, resetDuration);
  }

  public async setDevice(
    config?: Partial<FormatConfig> & OutputDeviceConfig
  ): Promise<void> {
    if (!("setSinkId" in HTMLAudioElement.prototype)) {
      throw new Error("setSinkId is not supported in this browser");
    }

    // Extract outputDeviceId from config
    const outputDeviceId = config?.outputDeviceId;

    // Note: sampleRate and format cannot be changed on an existing output
    // (would require recreating the AudioContext).
    // These options are only used during initial MediaDeviceOutput.create()

    // If deviceId is undefined, use empty string which resets to default device
    await this.audioElement.setSinkId(outputDeviceId || "");
  }

  public async close() {
    this.closed = true;
    this.playbackPending = false;
    this.context.removeEventListener("statechange", this.recoverPlayback);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.recoverPlayback);
    }
    // Clear any pending interrupt timeout
    if (this.interruptTimeout) {
      clearTimeout(this.interruptTimeout);
      this.interruptTimeout = null;
    }

    this.context.removeEventListener("statechange", this.handleStateChange);
    this.audioElement.removeEventListener("pause", this.checkPlayback);
    this.audioElement.removeEventListener("playing", this.checkPlayback);
    this.setResumeOnGesture(false);

    // The message listener closes over this output. Remove it and close the
    // port before tearing down the element, or Chromium retains both.
    this.worklet.port.removeEventListener("message", this.handleWorkletMessage);
    this.worklet.port.close();
    disconnectAudioNode(this.worklet);
    releaseAudioElementStream(this.audioElement);
    disconnectAudioNode(this.gain);
    disconnectAudioNode(this.analyser);
    this.listeners.clear();
    this.chunkMetadata.clear();

    // Remove audio element from DOM
    if (this.audioElement.parentNode) {
      this.audioElement.parentNode.removeChild(this.audioElement);
    }
    this.audioElement.pause();
    await this.context.close();
  }
}
