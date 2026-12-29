import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./audioConcatProcessor.generated.js", () => ({
  loadAudioConcatProcessor: vi.fn(),
}));

vi.mock("./compatibility.js", () => ({
  isIosDevice: () => false,
}));

import { loadAudioConcatProcessor } from "./audioConcatProcessor.generated.js";
import { MediaDeviceOutput } from "./output.js";

const OUTPUT = { format: "pcm" as const, sampleRate: 16000 };

class FakeMediaStream {
  constructor(private readonly tracks: { stop: ReturnType<typeof vi.fn> }[]) {}

  getTracks() {
    return this.tracks;
  }
}

class FakeAudio {
  src = "";
  autoplay = false;
  style = { display: "" };
  parentNode: { removeChild: (child: FakeAudio) => void } | null = null;
  paused = false;
  private currentSrcObject: unknown = null;
  readonly listeners = new Map<string, () => void>();
  addEventListener = vi.fn((type: string, listener: () => void) => {
    this.listeners.set(type, listener);
  });
  removeEventListener = vi.fn((type: string) => {
    this.listeners.delete(type);
  });
  load = vi.fn();
  pause = vi.fn();
  play = vi.fn().mockResolvedValue(undefined);
  setSinkId = vi.fn().mockResolvedValue(undefined);

  get srcObject() {
    return this.currentSrcObject;
  }

  set srcObject(value: unknown) {
    this.currentSrcObject = value;
    this.onSrcObject?.(value);
  }

  onSrcObject?: (value: unknown) => void;
}

function installOutputEnvironment() {
  const track = { stop: vi.fn() };
  const setSrcObject = vi.fn();
  const audios: FakeAudio[] = [];

  vi.stubGlobal("MediaStream", FakeMediaStream);
  const stream = new FakeMediaStream([track]);

  const removeChild = vi.fn((element: FakeAudio) => {
    element.parentNode = null;
  });

  class RecordingAudio extends FakeAudio {
    constructor() {
      super();
      this.onSrcObject = setSrcObject;
      audios.push(this);
    }
  }

  vi.stubGlobal("Audio", RecordingAudio);
  const documentListeners = new Map<string, EventListener>();
  vi.stubGlobal("document", {
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      documentListeners.set(type, listener);
    }),
    removeEventListener: vi.fn((type: string) => {
      documentListeners.delete(type);
    }),
    body: {
      appendChild: (element: FakeAudio) => {
        element.parentNode = { removeChild };
      },
    },
  });

  const gain = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    gain: {
      value: 1,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
  };
  const analyser = {
    frequencyBinCount: 32,
    connect: vi.fn(),
    disconnect: vi.fn(),
    getByteFrequencyData: vi.fn(),
  };
  const port = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    start: vi.fn(),
    close: vi.fn(),
    postMessage: vi.fn(),
  };
  const worklet = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    port,
  };
  const audioContext = {
    sampleRate: OUTPUT.sampleRate,
    state: "running" as string,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn().mockResolvedValue(undefined),
    createAnalyser: vi.fn(() => analyser),
    createGain: vi.fn(() => gain),
    createMediaStreamDestination: vi.fn(() => ({ stream })),
    currentTime: 0,
  };

  const AudioContextMock = vi.fn(function MockAudioContext() {
    return audioContext;
  });
  vi.stubGlobal("AudioContext", AudioContextMock);
  vi.mocked(loadAudioConcatProcessor).mockResolvedValue(
    worklet as unknown as AudioWorkletNode
  );

  return {
    AudioContextMock,
    analyser,
    audioContext,
    audios,
    documentListeners,
    gain,
    port,
    removeChild,
    setSrcObject,
    track,
    worklet,
  };
}

function lastCallOrder(mock: { mock: { invocationCallOrder: number[] } }) {
  const order = mock.mock.invocationCallOrder;
  return order[order.length - 1] ?? -1;
}

describe("MediaDeviceOutput.close", () => {
  afterEach(() => {
    vi.mocked(loadAudioConcatProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  it("releases the worklet port and audio element, then closes the context", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const audio = env.audios[0];
    expect(audio).toBeDefined();
    const listener = vi.fn();
    output.addListener(listener);
    const handler = env.port.addEventListener.mock.calls[0]?.[1] as
      | ((event: { data: { type: "process"; finished: boolean } }) => void)
      | undefined;

    await output.close();

    expect(env.port.removeEventListener).toHaveBeenCalledWith(
      "message",
      handler
    );
    expect(env.port.close).toHaveBeenCalledOnce();
    expect(env.worklet.disconnect).toHaveBeenCalledOnce();
    expect(env.gain.disconnect).toHaveBeenCalledOnce();
    expect(env.analyser.disconnect).toHaveBeenCalledOnce();
    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.setSrcObject).toHaveBeenLastCalledWith(null);
    expect(audio?.srcObject).toBeNull();
    expect(env.removeChild).toHaveBeenCalledWith(audio);
    expect(audio?.pause).toHaveBeenCalledOnce();
    expect(env.audioContext.close).toHaveBeenCalledOnce();

    const sequence = [
      env.port.removeEventListener,
      env.port.close,
      env.worklet.disconnect,
      env.track.stop,
      env.setSrcObject,
      env.gain.disconnect,
      env.analyser.disconnect,
      env.removeChild,
      audio?.pause,
      env.audioContext.close,
    ].map(mock => lastCallOrder(mock!));
    expect(sequence).toEqual([...sequence].sort((a, b) => a - b));

    handler?.({ data: { type: "process", finished: true } });
    expect(listener).not.toHaveBeenCalled();
  });

  it("still closes the context when nodes are already disconnected", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const disconnected = new DOMException(
      "node is not connected",
      "InvalidAccessError"
    );
    env.worklet.disconnect.mockImplementation(() => {
      throw disconnected;
    });
    env.gain.disconnect.mockImplementation(() => {
      throw disconnected;
    });
    env.analyser.disconnect.mockImplementation(() => {
      throw disconnected;
    });

    await output.close();

    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.audios[0]?.srcObject).toBeNull();
    expect(env.audios[0]?.pause).toHaveBeenCalledOnce();
    expect(env.audioContext.close).toHaveBeenCalledOnce();
  });

  it("does not swallow an unexpected disconnect failure", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    env.worklet.disconnect.mockImplementation(() => {
      throw new Error("disconnect failed");
    });

    await expect(output.close()).rejects.toThrow("disconnect failed");
    expect(env.audioContext.close).not.toHaveBeenCalled();
  });

  it("propagates a failure from AudioContext.close", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const closeError = new DOMException(
      "Context is closed",
      "InvalidStateError"
    );
    env.audioContext.close.mockRejectedValueOnce(closeError);

    await expect(output.close()).rejects.toBe(closeError);
    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.audios[0]?.srcObject).toBeNull();
    expect(env.audios[0]?.pause).toHaveBeenCalledOnce();
  });

  it("closes an AudioContext that was passed to create", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create({
      ...OUTPUT,
      audioContext: env.audioContext as unknown as AudioContext,
    });

    expect(env.AudioContextMock).not.toHaveBeenCalled();
    await output.close();
    expect(env.audioContext.close).toHaveBeenCalledOnce();
  });

  it("releases srcObject when setup fails after the element is attached", async () => {
    const env = installOutputEnvironment();
    const workletError = new Error("worklet failed");
    vi.mocked(loadAudioConcatProcessor).mockRejectedValueOnce(workletError);

    await expect(MediaDeviceOutput.create(OUTPUT)).rejects.toBe(workletError);

    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.setSrcObject).toHaveBeenLastCalledWith(null);
    expect(env.audios[0]?.srcObject).toBeNull();
    expect(env.removeChild).toHaveBeenCalledOnce();
    expect(env.audios[0]?.pause).toHaveBeenCalledOnce();
    expect(env.audioContext.close).toHaveBeenCalledOnce();
    expect(env.port.close).not.toHaveBeenCalled();
  });
});

describe("MediaDeviceOutput.interrupt", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(loadAudioConcatProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  it("fades out from the current volume starting now, not from when the last chunk arrived", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);

    // The last chunk arrives at 0 s, and the user interrupts 3 s later while
    // it is still playing
    output.playAudio(new ArrayBuffer(2));
    env.audioContext.currentTime = 3;
    output.interrupt();

    const { gain } = env.gain;
    expect(gain.cancelScheduledValues).toHaveBeenLastCalledWith(3);
    expect(gain.setValueAtTime).toHaveBeenCalledExactlyOnceWith(1, 3);
    expect(gain.exponentialRampToValueAtTime).toHaveBeenCalledExactlyOnceWith(
      0.0001,
      3.15
    );
    const sequence = [
      gain.cancelScheduledValues,
      gain.setValueAtTime,
      gain.exponentialRampToValueAtTime,
    ].map(lastCallOrder);
    expect(sequence).toEqual([...sequence].sort((a, b) => a - b));
  });

  it("fades out from the volume set with setVolume", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);

    output.setVolume(0.4);
    env.audioContext.currentTime = 1;
    output.interrupt();

    expect(env.gain.gain.setValueAtTime).toHaveBeenCalledExactlyOnceWith(
      0.4,
      1
    );
  });

  it("keeps fading from the current level when interrupted again mid-fade", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const { gain } = env.gain;

    output.interrupt();
    // Halfway through the fade. Some browsers compute `value` from the
    // schedule, so cancelling the ramp first would report full volume again.
    gain.value = 0.01;
    gain.cancelScheduledValues.mockImplementation(() => {
      gain.value = 1;
    });
    env.audioContext.currentTime = 0.075;
    output.interrupt();

    expect(gain.setValueAtTime).toHaveBeenLastCalledWith(0.01, 0.075);
  });

  it("flushes queued audio once the fade ends and restores the volume with the next audio", async () => {
    vi.useFakeTimers();
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    output.playAudio(new ArrayBuffer(2));
    env.port.postMessage.mockClear();

    output.interrupt();
    expect(env.port.postMessage).toHaveBeenCalledExactlyOnceWith({
      type: "interrupt",
    });
    env.gain.gain.value = 0.0001;

    vi.advanceTimersByTime(149);
    expect(env.port.postMessage).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(1);
    expect(env.port.postMessage).toHaveBeenLastCalledWith({
      type: "clearInterrupted",
    });
    // The old queue may still be playing until the worklet gets the flush
    expect(env.gain.gain.value).toBe(0.0001);

    output.playAudio(new ArrayBuffer(2));
    expect(env.gain.gain.value).toBe(1);
  });
});

describe("MediaDeviceOutput stalled context", () => {
  afterEach(() => {
    vi.mocked(loadAudioConcatProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  it("resumes a stalled context, retrying on the next gesture until it runs", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const onStateChange = env.audioContext.addEventListener.mock
      .calls[0]?.[1] as () => void;
    env.audioContext.resume.mockClear();

    env.audioContext.state = "interrupted";
    onStateChange();
    expect(env.audioContext.resume).toHaveBeenCalledOnce();
    expect([...env.documentListeners.keys()]).toEqual([
      "touchend",
      "click",
      "keydown",
    ]);

    env.documentListeners.get("touchend")?.(new Event("touchend"));
    expect(env.audioContext.resume).toHaveBeenCalledTimes(2);
    expect(env.audios[0]?.play).toHaveBeenCalled();

    env.audioContext.state = "running";
    onStateChange();
    expect(env.documentListeners.size).toBe(0);

    env.audioContext.state = "suspended";
    onStateChange();
    await output.close();
    expect(env.documentListeners.size).toBe(0);
    expect(env.audioContext.removeEventListener).toHaveBeenCalledWith(
      "statechange",
      onStateChange
    );
  });

  it("retries a paused element on the next gesture, even with the context running", async () => {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const audio = env.audios[0]!;

    audio.paused = true;
    audio.listeners.get("pause")?.();
    expect(audio.play).not.toHaveBeenCalled();
    expect(env.documentListeners.size).toBe(3);

    env.documentListeners.get("touchend")?.(new Event("touchend"));
    expect(audio.play).toHaveBeenCalled();

    audio.paused = false;
    audio.listeners.get("playing")?.();
    expect(env.documentListeners.size).toBe(0);

    await output.close();
    expect(audio.listeners.size).toBe(0);
  });
});

describe("MediaDeviceOutput.getMediaStream", () => {
  afterEach(() => {
    vi.mocked(loadAudioConcatProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  function createTapGain() {
    return {
      connect: vi.fn(),
      disconnect: vi.fn(),
      gain: {
        value: 1,
        cancelScheduledValues: vi.fn(),
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
    };
  }

  async function createWithTap() {
    const env = installOutputEnvironment();
    const output = await MediaDeviceOutput.create(OUTPUT);
    const tapGain = createTapGain();
    const tapTrack = { stop: vi.fn() };
    const tapDestination = { stream: new FakeMediaStream([tapTrack]) };
    env.audioContext.createGain.mockReturnValueOnce(tapGain);
    env.audioContext.createMediaStreamDestination.mockReturnValueOnce(
      tapDestination
    );
    return { env, output, tapGain, tapTrack, tapDestination };
  }

  it("taps the worklet before the volume gain, once", async () => {
    const { env, output, tapGain, tapDestination } = await createWithTap();

    const stream = output.getMediaStream();

    expect(stream).toBe(tapDestination.stream);
    expect(env.worklet.connect).toHaveBeenLastCalledWith(tapGain);
    expect(tapGain.connect).toHaveBeenCalledExactlyOnceWith(tapDestination);
    expect(output.getMediaStream()).toBe(stream);
    expect(env.audioContext.createMediaStreamDestination).toHaveBeenCalledTimes(
      2
    );
  });

  it("ignores the volume but follows the interrupt fade", async () => {
    const { env, output, tapGain } = await createWithTap();
    output.getMediaStream();

    output.setVolume(0);
    expect(tapGain.gain.value).toBe(1);

    env.audioContext.currentTime = 2;
    output.interrupt();
    expect(tapGain.gain.setValueAtTime).toHaveBeenCalledExactlyOnceWith(1, 2);
    expect(
      tapGain.gain.exponentialRampToValueAtTime
    ).toHaveBeenCalledExactlyOnceWith(0.0001, 2.15);

    tapGain.gain.value = 0.0001;
    output.playAudio(new ArrayBuffer(2));
    expect(tapGain.gain.cancelScheduledValues).toHaveBeenLastCalledWith(2);
    expect(tapGain.gain.value).toBe(1);
  });

  it("starts quiet when requested during an interrupt fade", async () => {
    const { output, tapGain } = await createWithTap();
    output.interrupt();

    output.getMediaStream();

    expect(tapGain.gain.value).toBe(0.0001);
  });

  it("starts audible when new audio cut the interrupt fade short", async () => {
    const { output, tapGain } = await createWithTap();
    output.interrupt();
    output.playAudio(new ArrayBuffer(2));

    output.getMediaStream();

    expect(tapGain.gain.value).toBe(1);
  });

  it("ends the stream on close", async () => {
    const { output, tapGain, tapTrack } = await createWithTap();
    output.getMediaStream();

    await output.close();

    expect(tapTrack.stop).toHaveBeenCalledOnce();
    expect(tapGain.disconnect).toHaveBeenCalledOnce();
  });

  it("returns undefined once the context is closed", async () => {
    const { env, output } = await createWithTap();
    await output.close();
    env.audioContext.state = "closed";

    expect(output.getMediaStream()).toBeUndefined();
  });
});
