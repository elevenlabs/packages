import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { Server } from "mock-socket";
import { Conversation } from "./platform/web/index.js";

const TONE_HZ = 440;
const TONE_AMPLITUDE = 0.5;
const TONE_MS = 2000;
const CHUNK_MS = 100;
const LEAD_MS = { paced: 500, burst: 1000 };
const JITTER_MS = [0, 60, -40, 30, -50, 20, 50, -30, 10, -20];
const WINDOW_SIZE = 4096;
const BLOCK_SIZE = 256;
const MIN_BLOCK_RMS = 0.1;
const MAX_DEVIATION = 0.005;
const SILENCE_LEVEL = 1e-3;
const MIN_GAP_SAMPLES = 4;
const LIBSAMPLERATE_PATH =
  "/node_modules/@alexanderolsen/libsamplerate-js/dist/libsamplerate.worklet.js";

const RECORDER_SOURCE = `registerProcessor("pitch-recorder", class extends AudioWorkletProcessor {
  process([input]) {
    if (input[0]) this.port.postMessage(input[0].slice());
    return true;
  }
});`;

const RealAudioContext = window.AudioContext;

type Format = "pcm" | "ulaw";
type Delivery = "paced" | "burst";

function encodeUlaw(sample: number): number {
  const BIAS = 0x84;
  const sign = sample < 0 ? 0x80 : 0;
  const magnitude = Math.min(Math.abs(sample), 32635) + BIAS;
  const exponent = Math.max(0, Math.floor(Math.log2(magnitude)) - 7);
  const mantissa = (magnitude >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

function toneChunks({
  format,
  sampleRate,
}: {
  format: Format;
  sampleRate: number;
}): string[] {
  const samplesPerChunk = (sampleRate * CHUNK_MS) / 1000;
  const chunkCount = TONE_MS / CHUNK_MS;
  return Array.from({ length: chunkCount }, (_, chunkIndex) => {
    const samples = Array.from({ length: samplesPerChunk }, (_, i) => {
      const t = (chunkIndex * samplesPerChunk + i) / sampleRate;
      return Math.round(
        Math.sin(2 * Math.PI * TONE_HZ * t) * TONE_AMPLITUDE * 32767
      );
    });
    const bytes =
      format === "ulaw"
        ? Uint8Array.from(samples, encodeUlaw)
        : new Uint8Array(Int16Array.from(samples).buffer);
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
  });
}

function sendTimesMs(delivery: Delivery): number[] {
  const chunkCount = TONE_MS / CHUNK_MS;
  return Array.from({ length: chunkCount }, (_, i) =>
    Math.max(
      0,
      i * CHUNK_MS -
        LEAD_MS[delivery] +
        (delivery === "burst" ? JITTER_MS[i % JITTER_MS.length] : 0)
    )
  );
}

function rejectAgentSampleRate() {
  vi.spyOn(navigator.mediaDevices, "getSupportedConstraints").mockReturnValue(
    {}
  );
  vi.stubGlobal(
    "AudioContext",
    class extends RealAudioContext {
      constructor(options?: AudioContextOptions) {
        if (options?.sampleRate != null) {
          throw new DOMException(
            "The requested sampleRate is not supported.",
            "NotSupportedError"
          );
        }
        super(options);
      }
    }
  );
}

async function startRecording(stream: MediaStream) {
  const context = new RealAudioContext();
  await context.audioWorklet.addModule(
    URL.createObjectURL(
      new Blob([RECORDER_SOURCE], { type: "application/javascript" })
    )
  );
  const source = context.createMediaStreamSource(stream);
  const recorder = new AudioWorkletNode(context, "pitch-recorder");
  const blocks: Float32Array[] = [];
  recorder.port.onmessage = ({ data }) => {
    assert(data instanceof Float32Array);
    blocks.push(data);
  };
  source.connect(recorder);
  await context.resume();
  return {
    sampleRate: context.sampleRate,
    stop: async () => {
      source.disconnect();
      recorder.disconnect();
      await context.close();
      return Float32Array.from(blocks.flatMap(block => Array.from(block)));
    },
  };
}

function rms(samples: Float32Array): number {
  return Math.sqrt(
    samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length
  );
}

function isSteadyTone(window: Float32Array): boolean {
  return Array.from({ length: window.length / BLOCK_SIZE }, (_, i) =>
    window.subarray(i * BLOCK_SIZE, (i + 1) * BLOCK_SIZE)
  ).every(block => rms(block) > MIN_BLOCK_RMS);
}

function estimateFrequency({
  window,
  sampleRate,
}: {
  window: Float32Array;
  sampleRate: number;
}): number {
  const crossings = Array.from(window.subarray(1), (sample, i) => ({
    previous: window[i],
    sample,
    i,
  }))
    .filter(({ previous, sample }) => previous < 0 && sample >= 0)
    .map(({ previous, sample, i }) => i + -previous / (sample - previous));
  const first = crossings[0];
  const last = crossings[crossings.length - 1];
  return ((crossings.length - 1) * sampleRate) / (last - first);
}

function findGaps({
  samples,
  sampleRate,
}: {
  samples: Float32Array;
  sampleRate: number;
}) {
  const toneStart = samples.findIndex(
    sample => Math.abs(sample) > MIN_BLOCK_RMS
  );
  const toneEnd = samples.reduce(
    (last, sample, index) => (Math.abs(sample) > MIN_BLOCK_RMS ? index : last),
    -1
  );
  const quietRuns = Array.from(samples.subarray(toneStart, toneEnd + 1)).reduce<
    { start: number; end: number }[]
  >((runs, sample, offset) => {
    if (Math.abs(sample) >= SILENCE_LEVEL) return runs;
    const index = toneStart + offset;
    const last = runs.at(-1);
    return last?.end === index
      ? [...runs.slice(0, -1), { start: last.start, end: index + 1 }]
      : [...runs, { start: index, end: index + 1 }];
  }, []);
  return quietRuns
    .filter(({ start, end }) => end - start >= MIN_GAP_SAMPLES)
    .map(({ start, end }) => ({
      start,
      end,
      timeMs: Math.round(((start - toneStart) * 1000) / sampleRate),
      lengthMs: Math.round(((end - start) * 10000) / sampleRate) / 10,
    }));
}

function analyse({
  samples,
  sampleRate,
}: {
  samples: Float32Array;
  sampleRate: number;
}) {
  const gaps = findGaps({ samples, sampleRate });
  const windows = Array.from(
    { length: Math.floor(samples.length / WINDOW_SIZE) },
    (_, i) => ({
      start: i * WINDOW_SIZE,
      end: (i + 1) * WINDOW_SIZE,
      timeMs: Math.round((i * WINDOW_SIZE * 1000) / sampleRate),
    })
  )
    .filter(
      ({ start, end }) => !gaps.some(gap => gap.start < end && gap.end > start)
    )
    .map(({ start, end, timeMs }) => ({
      timeMs,
      window: samples.subarray(start, end),
    }))
    .filter(({ window }) => isSteadyTone(window));
  const measured = windows.map(({ timeMs, window }) => ({
    timeMs,
    frequency: estimateFrequency({ window, sampleRate }),
  }));
  return {
    gaps: gaps.map(({ timeMs, lengthMs }) => ({ timeMs, lengthMs })),
    steadyMs: Math.round((windows.length * WINDOW_SIZE * 1000) / sampleRate),
    offPitch: measured.filter(
      ({ frequency }) => Math.abs(frequency / TONE_HZ - 1) > MAX_DEVIATION
    ),
  };
}

async function playTone({
  outputFormat,
  delivery,
}: {
  outputFormat: string;
  delivery: Delivery;
}) {
  const [format, rate] = outputFormat.split("_");
  assert(format === "pcm" || format === "ulaw");
  const sampleRate = Number(rate);
  const path = `pitch-${outputFormat}-${delivery}-${Date.now()}`;
  const server = new Server(`wss://api.elevenlabs.io/voice/${path}`);
  const socketPromise = new Promise<{ send: (data: string) => void }>(resolve =>
    server.on("connection", resolve)
  );
  const conversationPromise = Conversation.startSession({
    signedUrl: `wss://api.elevenlabs.io/voice/${path}`,
    connectionType: "websocket",
    connectionDelay: { default: 0 },
    libsampleratePath: LIBSAMPLERATE_PATH,
  });
  const socket = await socketPromise;
  socket.send(
    JSON.stringify({
      type: "conversation_initiation_metadata",
      conversation_initiation_metadata_event: {
        conversation_id: path,
        agent_output_audio_format: outputFormat,
      },
    })
  );
  const conversation = await conversationPromise;

  const audioElement = Array.from(document.querySelectorAll("audio")).at(-1);
  assert(audioElement?.srcObject instanceof MediaStream);
  const recording = await startRecording(audioElement.srcObject);

  const chunks = toneChunks({ format, sampleRate });
  const times = sendTimesMs(delivery);
  await Promise.all(
    chunks.map(
      (audio, i) =>
        new Promise<void>(resolve =>
          setTimeout(() => {
            socket.send(
              JSON.stringify({
                type: "audio",
                audio_event: { audio_base_64: audio, event_id: 1 },
              })
            );
            resolve();
          }, times[i])
        )
    )
  );
  await new Promise(resolve => setTimeout(resolve, LEAD_MS[delivery] + 500));

  const samples = await recording.stop();
  await conversation.endSession();
  server.close();
  return analyse({ samples, sampleRate: recording.sampleRate });
}

const OUTPUT_FORMATS = [
  "pcm_16000",
  "pcm_22050",
  "pcm_24000",
  "pcm_44100",
  "pcm_48000",
  "ulaw_8000",
];

describe("Playback pitch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe.each(["native", "resampled"])("%s output rate", mode => {
    it.each(
      OUTPUT_FORMATS.flatMap(outputFormat =>
        (["paced", "burst"] as const).map(delivery => ({
          outputFormat,
          delivery,
        }))
      )
    )(
      "plays a steady tone from $outputFormat ($delivery)",
      async ({ outputFormat, delivery }) => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        if (mode === "resampled") {
          rejectAgentSampleRate();
        }
        const { gaps, steadyMs, offPitch } = await playTone({
          outputFormat,
          delivery,
        });
        expect.soft(gaps).toEqual([]);
        expect.soft(offPitch).toEqual([]);
        expect(steadyMs).toBeGreaterThan(TONE_MS * 0.5);
      },
      15000
    );
  });
});
