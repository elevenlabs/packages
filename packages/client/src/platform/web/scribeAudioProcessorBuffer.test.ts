import { describe, expect, it, vi } from "vitest";

const { sources } = vi.hoisted(() => ({ sources: [] as string[] }));
vi.mock("./createWorkletModuleLoader.js", () => ({
  createWorkletModuleLoader: (_name: string, _hash: string, source: string) => {
    sources.push(source);
    return async () => {};
  },
}));
await import("./scribeAudioProcessor.generated.js");

const BLOCK = 128;

type Processor = {
  buffer: Float32Array;
  port: { onmessage: (event: { data: unknown }) => void };
  process(inputs: Float32Array[][]): boolean;
};

function createProcessor() {
  const chunks: Int16Array[] = [];
  const flushedAt: number[] = [];
  let Registered: (new () => Processor) | undefined;
  class FakeAudioWorkletProcessor {
    port = {
      onmessage: null,
      postMessage: (data: { audioData: ArrayBuffer } | { type: "flushed" }) => {
        if ("audioData" in data) {
          chunks.push(new Int16Array(data.audioData));
        } else {
          expect(data).toEqual({ type: "flushed" });
          flushedAt.push(chunks.length);
        }
      },
    };
  }
  new Function("AudioWorkletProcessor", "registerProcessor", sources[0])(
    FakeAudioWorkletProcessor,
    (_name: string, processor: new () => Processor) => {
      Registered = processor;
    }
  );
  if (!Registered) {
    throw new Error("the worklet did not register a processor");
  }
  return { processor: new Registered(), chunks, flushedAt };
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

// The chunks the processor has always produced: resample each 128 sample
// block with linear interpolation, and send everything collected so far once
// 4096 samples are in.
function expectedChunks(samples: Float32Array, ratio: number) {
  const chunks: Int16Array[] = [];
  let collected: number[] = [];
  let lastSample = 0;
  let accumulator = 0;
  for (let start = 0; start < samples.length; start += BLOCK) {
    for (const currentSample of samples.subarray(start, start + BLOCK)) {
      if (ratio === 1) {
        collected.push(currentSample);
        continue;
      }
      while (accumulator < 1) {
        collected.push(lastSample + (currentSample - lastSample) * accumulator);
        accumulator += ratio;
      }
      accumulator -= 1;
      lastSample = currentSample;
    }
    if (collected.length >= 4096) {
      chunks.push(toPcm16(collected));
      collected = [];
    }
  }
  return chunks;
}

function feed(processor: Processor, samples: Float32Array) {
  for (let start = 0; start < samples.length; start += BLOCK) {
    processor.process([[samples.subarray(start, start + BLOCK)]]);
  }
}

describe("the scribeAudioProcessor worklet", () => {
  it.each([
    { inputSampleRate: 16000, name: "a context already at 16 kHz" },
    { inputSampleRate: 48000, name: "a 48 kHz context" },
    { inputSampleRate: 44100, name: "a 44.1 kHz context" },
    { inputSampleRate: 8000, name: "an 8 kHz context" },
  ])("sends the same PCM16 chunks for $name", ({ inputSampleRate }) => {
    const { processor, chunks } = createProcessor();
    processor.port.onmessage({
      data: { type: "configure", inputSampleRate, outputSampleRate: 16000 },
    });
    const samples = microphoneSamples(inputSampleRate * 2);

    feed(processor, samples);

    const expected = expectedChunks(samples, inputSampleRate / 16000);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks).toEqual(expected);
  });

  it("sends blocks as they are when it was never configured", () => {
    const { processor, chunks } = createProcessor();
    const samples = microphoneSamples(4096 * 3);

    feed(processor, samples);

    expect(chunks).toEqual(expectedChunks(samples, 1));
  });

  it.each([16000, 44100, 48000])(
    "flushes partial chunks without changing the PCM at %i Hz",
    inputSampleRate => {
      const { processor, chunks, flushedAt } = createProcessor();
      processor.port.onmessage({
        data: { type: "configure", inputSampleRate, outputSampleRate: 16000 },
      });
      const flush = () => processor.port.onmessage({ data: { type: "flush" } });
      const ratio = inputSampleRate / 16000;
      // Feed one normal chunk, split partway through a resampling cycle.
      const blocks = Math.ceil((4096 * ratio) / BLOCK);
      const samples = microphoneSamples(blocks * BLOCK);

      feed(processor, samples.subarray(0, 11 * BLOCK));
      flush();
      flush();
      feed(processor, samples.subarray(11 * BLOCK));
      flush();

      expect(flushedAt).toEqual([1, 1, 2]);
      expect(Int16Array.from([...chunks[0], ...chunks[1]])).toEqual(
        expectedChunks(samples, ratio)[0]
      );
    }
  );

  it("acknowledges a flush at a full chunk boundary without extra audio", () => {
    const { processor, chunks, flushedAt } = createProcessor();
    feed(processor, microphoneSamples(4096));
    processor.port.onmessage({ data: { type: "flush" } });

    expect(flushedAt).toEqual([1]);
    expect(chunks).toHaveLength(1);
  });

  it("collects every chunk in the same buffer", () => {
    const { processor, chunks } = createProcessor();
    processor.port.onmessage({
      data: {
        type: "configure",
        inputSampleRate: 48000,
        outputSampleRate: 16000,
      },
    });
    const buffer = processor.buffer;

    feed(processor, microphoneSamples(48000 * 5));

    expect(chunks.length).toBeGreaterThan(10);
    expect(processor.buffer).toBe(buffer);
  });

  it("ignores a block that has no channels", () => {
    const { processor, chunks } = createProcessor();

    expect(processor.process([[]])).toBe(true);

    expect(chunks).toEqual([]);
  });
});
