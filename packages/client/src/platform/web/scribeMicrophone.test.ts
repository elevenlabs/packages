import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./scribeAudioProcessor.generated.js", () => ({
  loadScribeAudioProcessor: vi.fn(),
}));

import { loadScribeAudioProcessor } from "./scribeAudioProcessor.generated.js";
import { webScribeMicrophoneSetup } from "./scribeMicrophone.js";

function installAudioEnvironment(options?: {
  state?: "running" | "suspended";
  resumeError?: Error;
}) {
  const track = {
    getSettings: vi.fn(() => ({ sampleRate: 16000 })),
    stop: vi.fn(),
  };
  const stream = {
    getAudioTracks: vi.fn(() => [track]),
    getTracks: vi.fn(() => [track]),
  };
  const source = {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const scribeNode = {
    disconnect: vi.fn(),
    port: {
      onmessage: null as ((event: { data: unknown }) => void) | null,
      postMessage: vi.fn(),
    },
  };
  const audioContext = {
    audioWorklet: {},
    close: vi.fn().mockResolvedValue(undefined),
    createMediaStreamSource: vi.fn(() => source),
    resume: options?.resumeError
      ? vi.fn().mockRejectedValue(options.resumeError)
      : vi.fn().mockResolvedValue(undefined),
    sampleRate: 16000,
    state: options?.state ?? "running",
  };

  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
  vi.stubGlobal(
    "AudioContext",
    vi.fn(function MockAudioContext() {
      return audioContext;
    })
  );

  vi.mocked(loadScribeAudioProcessor).mockResolvedValue(
    scribeNode as unknown as AudioWorkletNode
  );

  return { audioContext, scribeNode, source, track };
}

describe("webScribeMicrophoneSetup", () => {
  afterEach(() => {
    vi.mocked(loadScribeAudioProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  it("retains the successful setup cleanup behavior", async () => {
    const { audioContext, scribeNode, source, track } =
      installAudioEnvironment();

    const result = await webScribeMicrophoneSetup({}, vi.fn());
    result.cleanup();

    expect(result.mediaStreamTrack).toBe(track);
    expect(source.connect).toHaveBeenCalledWith(scribeNode);
    expect(track.stop).toHaveBeenCalledOnce();
    expect(source.disconnect).toHaveBeenCalledOnce();
    expect(scribeNode.disconnect).toHaveBeenCalledOnce();
    expect(audioContext.close).toHaveBeenCalledOnce();
  });

  it("delivers audio and flush callbacks in worklet order", async () => {
    const { scribeNode } = installAudioEnvironment();
    const { port } = scribeNode;
    const events: string[] = [];
    const mic = await webScribeMicrophoneSetup({}, audio => events.push(audio));

    mic.flush!(() => events.push("first"));
    mic.flush!(() => events.push("second"));
    expect(port.postMessage.mock.calls).toEqual([
      [{ type: "flush" }],
      [{ type: "flush" }],
    ]);
    expect(events).toEqual([]);

    port.onmessage!({ data: { audioData: new Uint8Array([1, 2]).buffer } });
    port.onmessage!({ data: { type: "flushed" } });
    expect(events).toEqual(["AQI=", "first"]);
    port.onmessage!({ data: { type: "flushed" } });
    expect(events).toEqual(["AQI=", "first", "second"]);

    mic.flush!(() => events.push("late"));
    mic.cleanup();
    expect(port.onmessage).toBeNull();
  });

  it("releases the stream and AudioContext when worklet loading fails", async () => {
    const { audioContext, track } = installAudioEnvironment();
    const workletError = new Error("worklet blocked");
    vi.mocked(loadScribeAudioProcessor).mockRejectedValueOnce(workletError);

    await expect(webScribeMicrophoneSetup({}, vi.fn())).rejects.toThrow(
      workletError
    );

    expect(track.stop).toHaveBeenCalledOnce();
    expect(audioContext.close).toHaveBeenCalledOnce();
  });

  it("forwards a custom workletPaths.scribeAudioProcessor to the loader", async () => {
    installAudioEnvironment();

    await webScribeMicrophoneSetup(
      { workletPaths: { scribeAudioProcessor: "/vendor/scribe-processor.js" } },
      vi.fn()
    );

    expect(loadScribeAudioProcessor).toHaveBeenCalledWith(
      expect.anything(),
      "/vendor/scribe-processor.js"
    );
  });

  it("passes undefined to the loader when no workletPaths are provided", async () => {
    installAudioEnvironment();

    await webScribeMicrophoneSetup({}, vi.fn());

    expect(loadScribeAudioProcessor).toHaveBeenCalledWith(
      expect.anything(),
      undefined
    );
  });

  it("releases the partial pipeline when AudioContext resume fails", async () => {
    const resumeError = new Error("resume failed");
    const { audioContext, scribeNode, source, track } = installAudioEnvironment(
      { state: "suspended", resumeError }
    );

    await expect(webScribeMicrophoneSetup({}, vi.fn())).rejects.toThrow(
      resumeError
    );

    expect(track.stop).toHaveBeenCalledOnce();
    expect(source.disconnect).toHaveBeenCalledOnce();
    expect(scribeNode.disconnect).toHaveBeenCalledOnce();
    expect(audioContext.close).toHaveBeenCalledOnce();
  });
});
