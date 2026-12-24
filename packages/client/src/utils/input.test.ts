import { describe, it, expect, afterEach, vi } from "vitest";
import { MediaDeviceInput } from "../platform/web/input.js";
import type { InputMessageEvent } from "../InputController.js";

describe("MediaDeviceInput", () => {
  let input: MediaDeviceInput | null = null;

  afterEach(async () => {
    await input?.close();
    input = null;
    vi.restoreAllMocks();
  });

  it("delivers audio data to listeners", async () => {
    input = await MediaDeviceInput.create({
      sampleRate: 16000,
      format: "pcm",
    });

    const event = await new Promise<InputMessageEvent>(resolve => {
      input!.addListener(resolve);
    });

    const [encodedAudio, volume] = event.data;
    expect(encodedAudio).toBeInstanceOf(Int16Array);
    expect(encodedAudio.length).toBeGreaterThan(0);
    expect(volume).toBeTypeOf("number");
  });

  it("stops the new microphone track when closed while switching devices", async () => {
    const created = await MediaDeviceInput.create({
      sampleRate: 16000,
      format: "pcm",
    });

    const getUserMedia = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices
    );
    const newTracks: MediaStreamTrack[] = [];
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockImplementation(
      async constraints => {
        const stream = await getUserMedia(constraints);
        newTracks.push(...stream.getTracks());
        return stream;
      }
    );

    const switching = created.setDevice({});
    await created.close();
    await switching;

    expect(newTracks.length).toBeGreaterThan(0);
    expect(newTracks.every(track => track.readyState === "ended")).toBe(true);
  });

  describe("after an interruption", () => {
    async function startInput() {
      const resume = vi.spyOn(AudioContext.prototype, "resume");
      const getUserMedia = vi.spyOn(navigator.mediaDevices, "getUserMedia");
      input = await MediaDeviceInput.create({
        sampleRate: 16000,
        format: "pcm",
      });
      const chunks: Int16Array[] = [];
      input.addListener(({ data: [audio] }) => {
        chunks.push(audio as unknown as Int16Array);
      });
      const stream = await getUserMedia.mock.results[0]!.value;
      return {
        chunks,
        context: resume.mock.contexts[0] as AudioContext,
        getUserMedia,
        resume,
        track: stream.getAudioTracks()[0]!,
      };
    }

    function wait(ms: number) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }

    function hasSound(chunk: Int16Array) {
      return chunk.some(sample => sample !== 0);
    }

    it("sends chunks again after they stop with the context", async () => {
      const { chunks, context, resume } = await startInput();
      await vi.waitFor(() => expect(chunks.length).toBeGreaterThan(0));

      resume.mockResolvedValue(undefined);
      await context.suspend();
      await vi.waitFor(() => expect(resume).toHaveBeenCalledTimes(2));
      await wait(200);
      chunks.length = 0;
      await wait(500);
      expect(chunks).toHaveLength(0);

      resume.mockRestore();
      document.dispatchEvent(new Event("click"));
      await vi.waitFor(() => expect(chunks.length).toBeGreaterThan(0));
      expect(context.state).toBe("running");
    });

    it("sends sound again after chunks turn silent with the track", async () => {
      const { chunks, context, track } = await startInput();
      await vi.waitFor(() => expect(chunks.some(hasSound)).toBe(true), 3000);

      // A disabled track renders silence like a muted one
      track.enabled = false;
      Object.defineProperty(track, "muted", { value: true });
      track.dispatchEvent(new Event("mute"));
      await context.suspend();
      await vi.waitFor(() => expect(context.state).toBe("running"));
      await wait(200);
      chunks.length = 0;
      await wait(1500);
      expect(context.state).toBe("running");
      expect(chunks.length).toBeGreaterThan(0);
      expect(chunks.some(hasSound)).toBe(false);

      document.dispatchEvent(new Event("click"));
      await vi.waitFor(() => expect(chunks.some(hasSound)).toBe(true), 3000);
      expect(track.readyState).toBe("ended");
    });

    it("reopens an ended track again only after it delivered sound, even while muted", async () => {
      const { getUserMedia } = await startInput();
      const stopListening = vi.spyOn(
        MessagePort.prototype,
        "removeEventListener"
      );
      await input!.setMuted(true);

      async function endCurrentTrack() {
        const stream = await getUserMedia.mock.results.at(-1)!.value;
        const [track] = stream.getAudioTracks();
        track.stop();
        track.dispatchEvent(new Event("ended"));
      }

      await endCurrentTrack();
      await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
      await vi.waitFor(() => expect(stopListening).toHaveBeenCalled(), 3000);

      await endCurrentTrack();
      await vi.waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(3));
    });
  });

  describe("with resampling", () => {
    const SAMPLE_RATE = 16000;
    const RESAMPLED = 0.25;

    function scriptUrl(source: string) {
      return URL.createObjectURL(
        new Blob([source], { type: "application/javascript" })
      );
    }

    function constantResampler({
      fail,
      delayMs,
    }: {
      fail: boolean;
      delayMs: number;
    }) {
      return scriptUrl(`globalThis.LibSampleRate = {
        create: async (_channels, inputSampleRate, outputSampleRate) => {
          // worklet scope has no setTimeout
          const emptyModule = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
          const end = Date.now() + ${delayMs};
          while (Date.now() < end) {
            await WebAssembly.compile(emptyModule);
          }
          if (${fail}) {
            throw "invalid outputSampleRate";
          }
          const ratio = outputSampleRate / inputSampleRate;
          return {
            full: samples =>
              new Float32Array(Math.round(samples.length * ratio)).fill(${RESAMPLED}),
          };
        },
      };`);
    }

    function createInputAtDeviceRate(libsampleratePath: string) {
      vi.spyOn(
        navigator.mediaDevices,
        "getSupportedConstraints"
      ).mockReturnValue({});
      const stopTrack = vi.spyOn(MediaStreamTrack.prototype, "stop");
      const created = MediaDeviceInput.create({
        sampleRate: SAMPLE_RATE,
        format: "pcm",
        libsampleratePath,
      });
      return { created, stopTrack };
    }

    it("sends only resampled audio once the resampler is ready", async () => {
      const { created } = createInputAtDeviceRate(
        constantResampler({ fail: false, delayMs: 300 })
      );
      input = await created;

      const chunks: Int16Array[] = [];
      input.addListener(({ data: [audio] }) => {
        chunks.push(audio as unknown as Int16Array);
      });
      await vi.waitFor(() => expect(chunks.length).toBeGreaterThan(5));

      for (const chunk of chunks) {
        expect(chunk).toEqual(
          new Int16Array(chunk.length).fill(RESAMPLED * 32767)
        );
      }
    });

    it("fails and releases the microphone if the resampler can't be created", async () => {
      const { created, stopTrack } = createInputAtDeviceRate(
        constantResampler({ fail: true, delayMs: 0 })
      );

      await expect(created).rejects.toThrow(
        "Failed to create audio resampler: invalid outputSampleRate"
      );
      expect(stopTrack).toHaveBeenCalled();
    });

    it("fails if libsamplerate is not loaded", async () => {
      const { created } = createInputAtDeviceRate(scriptUrl(""));

      await expect(created).rejects.toThrow(
        "Failed to create audio resampler: libsamplerate is not loaded"
      );
    });
  });
});
