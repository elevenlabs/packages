import LibSampleRate from "@alexanderolsen/libsamplerate-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sources } = vi.hoisted(() => ({ sources: [] as string[] }));
vi.mock("./createWorkletModuleLoader.js", () => ({
  createWorkletModuleLoader: (_name: string, _hash: string, source: string) => {
    sources.push(source);
    return async () => {};
  },
}));
await import("./scribeAudioProcessor.generated.js");

const BLOCK = 128;
const TARGET_SAMPLE_RATE = 16000;

type Processor = {
  buffer: Float32Array;
  port: { onmessage: (event: { data: unknown }) => void };
  process(inputs: Float32Array[][]): boolean;
};

function createProcessor(contextSampleRate = TARGET_SAMPLE_RATE) {
  const chunks: Int16Array[] = [];
  const messages: unknown[] = [];
  let Registered: (new () => Processor) | undefined;
  class FakeAudioWorkletProcessor {
    port = {
      onmessage: null,
      postMessage: (message: { audioData: ArrayBuffer } | { type: string }) => {
        if ("audioData" in message) {
          chunks.push(new Int16Array(message.audioData));
        } else {
          messages.push(message);
        }
      },
    };
  }
  new Function(
    "AudioWorkletProcessor",
    "registerProcessor",
    "sampleRate",
    sources[0]
  )(
    FakeAudioWorkletProcessor,
    (_name: string, processor: new () => Processor) => {
      Registered = processor;
    },
    contextSampleRate
  );
  if (!Registered) {
    throw new Error("the worklet did not register a processor");
  }
  return { processor: new Registered(), chunks, messages };
}

async function createConfiguredProcessor(contextSampleRate: number) {
  const { processor, chunks, messages } = createProcessor(contextSampleRate);
  processor.port.onmessage({
    data: { type: "configure", outputSampleRate: TARGET_SAMPLE_RATE },
  });
  await vi.waitFor(() =>
    expect(messages).toEqual([{ type: "resampler_ready" }])
  );
  return { processor, chunks };
}

// A sweep that goes past full scale, so the clamp is covered too.
function microphoneSamples(length: number) {
  return Float32Array.from(
    { length },
    (_, i) => 1.2 * Math.sin(i * 0.05 + (i * i) / 500_000)
  );
}

function toPcm16(samples: number[]) {
  return Int16Array.from(samples, value => {
    const sample = Math.max(-1, Math.min(1, Math.fround(value)));
    return sample < 0 ? sample * 32768 : sample * 32767;
  });
}

// The chunks the processor should produce: resample each block with
// libsamplerate, and send everything collected so far once 4096 samples
// are in.
async function expectedChunks(
  samples: Float32Array,
  contextSampleRate: number,
  block = BLOCK
) {
  const resampler = await LibSampleRate.create(
    1,
    contextSampleRate,
    TARGET_SAMPLE_RATE
  );
  const chunks: Int16Array[] = [];
  let collected: number[] = [];
  for (let start = 0; start < samples.length; start += block) {
    collected.push(...resampler.full(samples.subarray(start, start + block)));
    if (collected.length >= 4096) {
      chunks.push(toPcm16(collected));
      collected = [];
    }
  }
  return chunks;
}

function feed(processor: Processor, samples: Float32Array, block = BLOCK) {
  for (let start = 0; start < samples.length; start += block) {
    processor.process([[samples.subarray(start, start + block)]]);
  }
}

describe("the scribeAudioProcessor worklet", () => {
  beforeEach(() => {
    vi.stubGlobal("LibSampleRate", LibSampleRate);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    { inputSampleRate: 16000, name: "a context already at 16 kHz" },
    { inputSampleRate: 48000, name: "a 48 kHz context" },
    { inputSampleRate: 44100, name: "a 44.1 kHz context" },
    { inputSampleRate: 8000, name: "an 8 kHz context" },
  ])("sends the same PCM16 chunks for $name", async ({ inputSampleRate }) => {
    const { processor, chunks } =
      await createConfiguredProcessor(inputSampleRate);
    const samples = microphoneSamples(inputSampleRate * 2);

    feed(processor, samples);

    const expected = await expectedChunks(samples, inputSampleRate);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks).toEqual(expected);
  });

  it.each([
    { inputSampleRate: 16000, block: 1000 },
    { inputSampleRate: 16000, block: 20000 },
    { inputSampleRate: 44100, block: 7 },
    { inputSampleRate: 44100, block: 1000 },
    { inputSampleRate: 8000, block: 20000 },
  ])(
    "keeps every sample from $block sample blocks at $inputSampleRate Hz",
    async ({ inputSampleRate, block }) => {
      const { processor, chunks } =
        await createConfiguredProcessor(inputSampleRate);
      const samples = microphoneSamples(inputSampleRate * 3);

      feed(processor, samples, block);

      expect(chunks.length).toBeGreaterThan(1);
      expect(chunks).toEqual(
        await expectedChunks(samples, inputSampleRate, block)
      );
    }
  );

  it("sends blocks as they are when it was never configured", async () => {
    const { processor, chunks } = createProcessor();
    const samples = microphoneSamples(4096 * 3);

    feed(processor, samples);

    expect(chunks).toEqual(await expectedChunks(samples, TARGET_SAMPLE_RATE));
  });

  it("collects every chunk in the same buffer", async () => {
    const { processor, chunks } = await createConfiguredProcessor(48000);
    const buffer = processor.buffer;

    feed(processor, microphoneSamples(48000 * 5));

    expect(chunks.length).toBeGreaterThan(10);
    expect(processor.buffer).toBe(buffer);
  });

  it("keeps collected samples when a larger block outgrows the buffer", () => {
    const { processor, chunks } = createProcessor();
    const samples = microphoneSamples(20000);

    processor.process([[samples.subarray(0, 100)]]);
    processor.process([[samples.subarray(100)]]);

    expect(chunks).toEqual([toPcm16(Array.from(samples))]);
  });

  it("ignores a block that has no channels", () => {
    const { processor, chunks } = createProcessor();

    expect(processor.process([[]])).toBe(true);

    expect(chunks).toEqual([]);
  });
});
