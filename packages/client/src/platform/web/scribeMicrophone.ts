import type {
  ScribeMicrophoneConfig,
  ScribeMicrophoneResult,
  ScribeMicrophoneSetup,
} from "../../scribe/microphone.js";
import { arrayBufferToBase64 } from "../../utils/audio.js";
import { loadScribeAudioProcessor } from "./scribeAudioProcessor.generated.js";

const TARGET_SAMPLE_RATE = 16000;

/**
 * Web implementation of Scribe microphone streaming.
 *
 * Uses `navigator.mediaDevices.getUserMedia`, `AudioContext`, and an
 * `AudioWorkletNode` to capture, resample, and encode microphone audio
 * as base64 PCM16 chunks.
 */
export const webScribeMicrophoneSetup: ScribeMicrophoneSetup = async (
  config: ScribeMicrophoneConfig,
  onAudioData: (base64Audio: string) => void
): Promise<ScribeMicrophoneResult> => {
  let stream: MediaStream | undefined;
  let audioContext: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let scribeNode: AudioWorkletNode | undefined;

  const pendingFlushes: Array<() => void> = [];

  const cleanup = () => {
    pendingFlushes.length = 0;
    for (const track of stream?.getTracks() ?? []) {
      track.stop();
    }
    source?.disconnect();
    if (scribeNode) {
      scribeNode.port.onmessage = null;
      scribeNode.disconnect();
    }
    void audioContext?.close();
  };

  try {
    // Get microphone access
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: config.deviceId,
        echoCancellation: config.echoCancellation ?? true,
        noiseSuppression: config.noiseSuppression ?? true,
        autoGainControl: config.autoGainControl ?? true,
        channelCount: config.channelCount ?? 1,
        sampleRate: { ideal: TARGET_SAMPLE_RATE },
      },
    });

    // Get the actual sample rate from the stream — the ideal may not have been honored
    const [audioTrack] = stream.getAudioTracks();
    const streamSampleRate = audioTrack?.getSettings().sampleRate;

    // Create audio context matching the stream's sample rate to avoid Firefox errors.
    // Firefox requires the AudioContext to match the microphone's native sample rate.
    audioContext = new AudioContext(
      streamSampleRate ? { sampleRate: streamSampleRate } : {}
    );

    // Load scribe worklet
    scribeNode = await loadScribeAudioProcessor(
      audioContext,
      config.workletPaths?.scribeAudioProcessor
    );

    // Set up audio pipeline
    source = audioContext.createMediaStreamSource(stream);

    // Configure the worklet with sample rate info for resampling
    // (only needed when AudioContext sample rate differs from target)
    if (audioContext.sampleRate !== TARGET_SAMPLE_RATE) {
      scribeNode.port.postMessage({
        type: "configure",
        inputSampleRate: audioContext.sampleRate,
        outputSampleRate: TARGET_SAMPLE_RATE,
      });
    }

    // Audio and flush acknowledgements arrive in order on the same port.
    const { port } = scribeNode;
    port.onmessage = event => {
      if (event.data.type === "flushed") {
        pendingFlushes.shift()?.();
        return;
      }
      onAudioData(arrayBufferToBase64(event.data.audioData));
    };

    // Connect audio pipeline
    source.connect(scribeNode);

    // Resume audio context if needed
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    return {
      mediaStreamTrack: audioTrack,
      flush(onFlushed) {
        port.postMessage({ type: "flush" });
        pendingFlushes.push(onFlushed);
      },
      cleanup,
    };
  } catch (error) {
    cleanup();
    throw error;
  }
};
