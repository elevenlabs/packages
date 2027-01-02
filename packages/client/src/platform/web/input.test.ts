import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

vi.mock("./rawAudioProcessor.generated.js", () => ({
  loadRawAudioProcessor: vi.fn(),
}));

vi.mock("./compatibility.js", () => ({
  isIosDevice: () => false,
}));

import { MediaDeviceInput } from "./input.js";
import { loadRawAudioProcessor } from "./rawAudioProcessor.generated.js";

const INPUT = { format: "pcm" as const, sampleRate: 16000 };

class FakeTrack extends EventTarget {
  muted = false;
  readyState: MediaStreamTrackState = "live";
  stop = vi.fn();
  getSettings = vi.fn(() => ({ deviceId: this.deviceId, sampleRate: 16000 }));

  constructor(private readonly deviceId: string) {
    super();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.dispatchEvent(new Event(muted ? "mute" : "unmute"));
  }

  end() {
    this.readyState = "ended";
    this.dispatchEvent(new Event("ended"));
  }
}

function installInputEnvironment() {
  const track = new FakeTrack("mic-1");
  const stream = {
    getTracks: vi.fn(() => [track]),
    getAudioTracks: vi.fn(() => [track]),
  };
  const source = { connect: vi.fn(), disconnect: vi.fn() };
  const analyser = {
    frequencyBinCount: 32,
    connect: vi.fn(),
    disconnect: vi.fn(),
    getByteFrequencyData: vi.fn(),
  };
  const port = {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    postMessage: vi.fn(),
    start: vi.fn(),
    close: vi.fn(),
  };
  const worklet = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    port,
  };
  const permissions = {
    state: "granted" as PermissionState,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  const audioContext = {
    sampleRate: INPUT.sampleRate,
    state: "running" as string,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    close: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn().mockResolvedValue(undefined),
    createAnalyser: vi.fn(() => analyser),
    createMediaStreamSource: vi.fn((_stream: MediaStream) => source),
    audioWorklet: {},
  };

  vi.stubGlobal("navigator", {
    mediaDevices: Object.assign(new EventTarget(), {
      getSupportedConstraints: vi.fn(() => ({ sampleRate: true })),
      getUserMedia: vi.fn().mockResolvedValue(stream),
    }),
    permissions: {
      query: vi.fn().mockResolvedValue(permissions),
    },
  });
  vi.stubGlobal("window", {
    AudioContext: vi.fn(function MockAudioContext() {
      return audioContext;
    }),
  });
  vi.mocked(loadRawAudioProcessor).mockResolvedValue(
    worklet as unknown as AudioWorkletNode
  );

  return { analyser, audioContext, permissions, port, source, track, worklet };
}

function lastCallOrder(mock: { mock: { invocationCallOrder: number[] } }) {
  const order = mock.mock.invocationCallOrder;
  return order[order.length - 1] ?? -1;
}

describe("MediaDeviceInput.close", () => {
  afterEach(() => {
    vi.mocked(loadRawAudioProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  it("closes the worklet port and disconnects the worklet while stopping the mic", async () => {
    const env = installInputEnvironment();
    const input = await MediaDeviceInput.create(INPUT);
    const listener = vi.fn();
    input.addListener(listener);

    await input.close();

    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.source.disconnect).toHaveBeenCalledOnce();
    expect(env.permissions.removeEventListener).toHaveBeenCalledWith(
      "change",
      expect.any(Function)
    );
    expect(env.worklet.disconnect).toHaveBeenCalledOnce();
    expect(env.analyser.disconnect).toHaveBeenCalledOnce();
    expect(env.port.close).toHaveBeenCalledOnce();
    expect(env.port.removeEventListener).not.toHaveBeenCalled();
    expect(env.audioContext.close).toHaveBeenCalledOnce();

    const sequence = [
      env.track.stop,
      env.source.disconnect,
      env.permissions.removeEventListener,
      env.worklet.disconnect,
      env.analyser.disconnect,
      env.port.close,
      env.audioContext.close,
    ].map(mock => lastCallOrder(mock));
    expect(sequence).toEqual([...sequence].sort((a, b) => a - b));
  });

  it("still closes the port and context when the worklet is already disconnected", async () => {
    const env = installInputEnvironment();
    const input = await MediaDeviceInput.create(INPUT);
    env.worklet.disconnect.mockImplementation(() => {
      throw new DOMException("node is not connected", "InvalidAccessError");
    });
    env.analyser.disconnect.mockImplementation(() => {
      throw new DOMException("node is not connected", "InvalidAccessError");
    });

    await input.close();

    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.port.close).toHaveBeenCalledOnce();
    expect(env.audioContext.close).toHaveBeenCalledOnce();
  });

  it("does not swallow an unexpected disconnect failure", async () => {
    const env = installInputEnvironment();
    const input = await MediaDeviceInput.create(INPUT);
    env.worklet.disconnect.mockImplementation(() => {
      throw new Error("disconnect failed");
    });

    await expect(input.close()).rejects.toThrow("disconnect failed");
    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.port.close).not.toHaveBeenCalled();
    expect(env.audioContext.close).not.toHaveBeenCalled();
  });

  it("propagates a failure from AudioContext.close", async () => {
    const env = installInputEnvironment();
    const input = await MediaDeviceInput.create(INPUT);
    const closeError = new DOMException(
      "Context is closed",
      "InvalidStateError"
    );
    env.audioContext.close.mockRejectedValueOnce(closeError);

    await expect(input.close()).rejects.toBe(closeError);
    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.port.close).toHaveBeenCalledOnce();
  });
});

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
}

function streamFor(deviceId: string) {
  const track = new FakeTrack(deviceId);
  return {
    stream: {
      id: deviceId,
      getTracks: () => [track],
      getAudioTracks: () => [track],
    } as unknown as MediaStream,
    track,
  };
}

describe("MediaDeviceInput.setDevice", () => {
  afterEach(() => {
    vi.mocked(loadRawAudioProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  function recordInstalledDevices(
    env: ReturnType<typeof installInputEnvironment>
  ) {
    const installed: string[] = [];
    env.audioContext.createMediaStreamSource.mockImplementation(stream => {
      const node = {
        connect: vi.fn(() => {
          installed.push(stream.id);
        }),
        disconnect: vi.fn(),
      };
      return node as ReturnType<
        typeof env.audioContext.createMediaStreamSource
      >;
    });
    return installed;
  }

  it("rejects an overlapping switch and installs the in-progress device", async () => {
    const env = installInputEnvironment();
    const onError = vi.fn();
    const input = await MediaDeviceInput.create({ ...INPUT, onError });
    const headset = streamFor("headset");
    const headsetGate = deferred<MediaStream>();
    let captureCalls = 0;
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(() => {
      captureCalls += 1;
      return headsetGate.promise;
    });
    const installed = recordInstalledDevices(env);

    const first = input.setDevice({ inputDeviceId: "headset" });
    try {
      await expect(
        input.setDevice({ inputDeviceId: "laptop" })
      ).rejects.toThrow("Input device is already being set");
      expect(onError).not.toHaveBeenCalled();
      expect(captureCalls).toBe(1);

      headsetGate.resolve(headset.stream);
      await first;

      expect(installed).toEqual(["headset"]);
      expect(navigator.mediaDevices.getUserMedia).toHaveBeenLastCalledWith({
        audio: expect.objectContaining({
          deviceId: { exact: "headset" },
        }),
      });
    } finally {
      headsetGate.resolve(headset.stream);
      await first.catch(() => undefined);
      await input.close();
    }
  });

  it("keeps rejecting retries after a rejected overlap until the original switch finishes", async () => {
    const env = installInputEnvironment();
    const onError = vi.fn();
    const input = await MediaDeviceInput.create({ ...INPUT, onError });
    const headset = streamFor("headset");
    const laptop = streamFor("laptop");
    const headsetGate = deferred<MediaStream>();
    const laptopGate = deferred<MediaStream>();
    let captureCalls = 0;
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementation(() => {
      captureCalls += 1;
      return captureCalls === 1 ? headsetGate.promise : laptopGate.promise;
    });
    const installed = recordInstalledDevices(env);

    const first = input.setDevice({ inputDeviceId: "headset" });
    try {
      await expect(
        input.setDevice({ inputDeviceId: "laptop" })
      ).rejects.toThrow("Input device is already being set");

      const retry = input.setDevice({ inputDeviceId: "laptop" });
      // Complete the retry's capture first. It must not be the stream that sticks.
      laptopGate.resolve(laptop.stream);
      await expect(retry).rejects.toThrow("Input device is already being set");
      expect(onError).not.toHaveBeenCalled();
      expect(installed).toEqual([]);
      expect(captureCalls).toBe(1);

      headsetGate.resolve(headset.stream);
      await first;

      expect(installed).toEqual(["headset"]);
      expect(laptop.track.stop).not.toHaveBeenCalled();
    } finally {
      headsetGate.resolve(headset.stream);
      laptopGate.resolve(laptop.stream);
      await first.catch(() => undefined);
      await input.close();
    }
  });

  it("stops the new microphone and clears the guard when close() runs during a switch", async () => {
    const env = installInputEnvironment();
    const input = await MediaDeviceInput.create(INPUT);
    const headset = streamFor("headset");
    const headsetGate = deferred<MediaStream>();
    vi.mocked(navigator.mediaDevices.getUserMedia).mockImplementationOnce(
      () => headsetGate.promise
    );

    const switching = input.setDevice({ inputDeviceId: "headset" });
    const closing = input.close();
    headsetGate.resolve(headset.stream);
    await switching;
    await closing;

    expect(headset.track.stop).toHaveBeenCalledOnce();
    expect(env.audioContext.createMediaStreamSource).toHaveBeenCalledOnce();

    const laptop = streamFor("laptop");
    vi.mocked(navigator.mediaDevices.getUserMedia).mockResolvedValueOnce(
      laptop.stream
    );
    await expect(
      input.setDevice({ inputDeviceId: "laptop" })
    ).resolves.toBeUndefined();
    expect(laptop.track.stop).toHaveBeenCalledOnce();
  });
});

describe("MediaDeviceInput recovery", () => {
  afterEach(() => {
    vi.mocked(loadRawAudioProcessor).mockReset();
    vi.unstubAllGlobals();
  });

  async function startInput({ muted = false } = {}) {
    const env = installInputEnvironment();
    env.track.muted = muted;
    const gestures = new EventTarget();
    const addGesture = vi.spyOn(gestures, "addEventListener");
    const removeGesture = vi.spyOn(gestures, "removeEventListener");
    vi.stubGlobal("document", gestures);
    const onError = vi.fn();
    const input = await MediaDeviceInput.create({ ...INPUT, onError });
    const getUserMedia = vi.mocked(navigator.mediaDevices.getUserMedia);
    getUserMedia.mockClear();
    env.audioContext.resume.mockClear();
    return {
      ...env,
      input,
      onError,
      getUserMedia,
      setContextState(state: string) {
        env.audioContext.state = state;
        env.audioContext.addEventListener.mock.calls[0]?.[1]();
      },
      interruptTrack(track: FakeTrack) {
        this.setContextState("interrupted");
        track.setMuted(true);
        this.setContextState("running");
      },
      sendVolume(volume: number) {
        for (const [, listener] of env.port.addEventListener.mock.calls) {
          listener({ data: [new Int16Array(1), volume] });
        }
      },
      waitsForGesture: () =>
        addGesture.mock.calls.length > removeGesture.mock.calls.length,
      async changeDevices() {
        navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
        await flush();
      },
      async pressKey() {
        gestures.dispatchEvent(new Event("keydown"));
        await flush();
      },
      // One tap fires both events
      async tap() {
        gestures.dispatchEvent(new Event("touchend"));
        gestures.dispatchEvent(new Event("click"));
        await flush();
      },
    };
  }

  function flush() {
    return new Promise(resolve => setTimeout(resolve, 0));
  }

  function failure(name: string) {
    return new DOMException("capture failed", name);
  }

  it.each(["suspended", "interrupted"])(
    "resumes a %s context, retrying on the next gesture until it runs",
    async state => {
      const env = await startInput();

      env.setContextState(state);
      expect(env.audioContext.resume).toHaveBeenCalledOnce();
      expect(env.waitsForGesture()).toBe(true);

      await env.tap();
      expect(env.audioContext.resume).toHaveBeenCalledTimes(3);
      expect(env.getUserMedia).not.toHaveBeenCalled();

      env.setContextState("running");
      expect(env.waitsForGesture()).toBe(false);
      await env.input.close();
    }
  );

  it("reopens a muted microphone once per tap, after the context resumes", async () => {
    const env = await startInput();
    const resumed = deferred<void>();
    env.audioContext.resume.mockReturnValue(resumed.promise);
    env.getUserMedia.mockResolvedValue(streamFor("mic-1").stream);

    env.track.setMuted(true);
    env.setContextState("interrupted");
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();

    env.setContextState("running");
    resumed.resolve();
    await flush();

    expect(env.getUserMedia).toHaveBeenCalledExactlyOnceWith({
      audio: expect.objectContaining({ deviceId: { exact: "mic-1" } }),
    });
    expect(env.track.stop).toHaveBeenCalledOnce();
    expect(env.onError).not.toHaveBeenCalled();
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("leaves the microphone alone when the interruption ends with unmute", async () => {
    const env = await startInput();

    env.interruptTrack(env.track);
    expect(env.waitsForGesture()).toBe(true);
    env.track.setMuted(false);
    expect(env.waitsForGesture()).toBe(false);

    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    await env.input.close();
  });

  it("keeps a track muted when no interruption came with the mute", async () => {
    const env = await startInput();

    env.track.setMuted(true);
    await env.tap();
    expect(env.waitsForGesture()).toBe(false);
    expect(env.getUserMedia).not.toHaveBeenCalled();
    await env.input.close();
  });

  it("keeps a later mute after an interruption has been recovered", async () => {
    const env = await startInput();
    const next = streamFor("mic-1");
    env.getUserMedia.mockResolvedValue(next.stream);

    env.interruptTrack(env.track);
    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    next.track.setMuted(true);
    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    await env.input.close();
  });

  function useClock() {
    let now = 5000;
    vi.stubGlobal("performance", { now: () => now });
    return {
      advance(ms: number) {
        now += ms;
      },
    };
  }

  async function startMutedBeforeInterruption() {
    const clock = useClock();
    const env = await startInput();
    clock.advance(60_000);
    env.track.setMuted(true);
    clock.advance(1001);
    env.setContextState("interrupted");
    return env;
  }

  it("resumes the context but keeps a mute older than the interruption", async () => {
    const env = await startMutedBeforeInterruption();
    env.audioContext.resume.mockClear();

    await env.tap();
    expect(env.audioContext.resume).toHaveBeenCalled();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(env.waitsForGesture()).toBe(true);

    env.setContextState("running");
    expect(env.waitsForGesture()).toBe(false);
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();

    env.setContextState("interrupted");
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    await env.input.close();
  });

  it.each([-1000, 0, 1000])(
    "reopens a microphone muted %i ms after the context stopped",
    async offset => {
      const clock = useClock();
      const env = await startInput();
      clock.advance(60_000);

      if (offset > 0) {
        env.setContextState("interrupted");
        clock.advance(offset);
        env.track.setMuted(true);
      } else {
        env.track.setMuted(true);
        clock.advance(-offset);
        env.setContextState("interrupted");
      }

      await env.tap();
      expect(env.getUserMedia).toHaveBeenCalledOnce();
      await env.input.close();
    }
  );

  it("still reopens the interruption's own mute when the context changes state later", async () => {
    const clock = useClock();
    const env = await startInput();

    env.interruptTrack(env.track);
    clock.advance(60_000);
    env.setContextState("interrupted");
    env.setContextState("suspended");

    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it.each([
    { age: 1000, calls: 1 },
    { age: 1001, calls: 0 },
  ])(
    "counts the age of a track that was already muted when first watched, $age ms",
    async ({ age, calls }) => {
      const clock = useClock();
      const env = await startInput({ muted: true });
      clock.advance(age);

      env.setContextState("interrupted");
      await env.tap();
      expect(env.getUserMedia).toHaveBeenCalledTimes(calls);
      await env.input.close();
    }
  );

  it("reopens a track that is muted again after an unmute ended the kept mute", async () => {
    const env = await startMutedBeforeInterruption();

    env.track.setMuted(false);
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();

    env.track.setMuted(true);
    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it("does not carry a kept mute over to a new track", async () => {
    const env = await startMutedBeforeInterruption();
    const next = streamFor("headset");
    next.track.muted = true;
    env.getUserMedia.mockResolvedValueOnce(next.stream);

    await env.input.setDevice({ inputDeviceId: "headset" });
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    await env.input.close();
  });

  const LOST_WHILE_MUTED =
    "Input device was lost while muted and was not reopened";

  async function startMuted(muteAge: number) {
    const clock = useClock();
    const env = await startInput();
    clock.advance(60_000);
    env.track.setMuted(true);
    clock.advance(muteAge);
    return { ...env, clock };
  }

  it.each([
    { age: 1000, calls: 1 },
    { age: 1001, calls: 0 },
    { age: 600_000, calls: 0 },
  ])(
    "reopens an unplugged microphone only if its mute is recent, $age ms",
    async ({ age, calls }) => {
      const env = await startMuted(age);
      env.getUserMedia.mockResolvedValue(streamFor("laptop").stream);

      env.track.end();
      await flush();
      expect(env.getUserMedia).toHaveBeenCalledTimes(calls);

      await env.tap();
      await env.pressKey();
      expect(env.getUserMedia).toHaveBeenCalledTimes(calls);
      expect(env.waitsForGesture()).toBe(false);
      expect(env.onError.mock.calls).toEqual(calls ? [] : [[LOST_WHILE_MUTED]]);
      await env.input.close();
    }
  );

  it("keeps a microphone unplugged while muted closed through a later interruption", async () => {
    const env = await startMuted(600_000);
    env.track.end();

    env.setContextState("interrupted");
    env.audioContext.resume.mockClear();
    await env.tap();
    expect(env.audioContext.resume).toHaveBeenCalled();

    env.setContextState("running");
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(env.onError).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it.each(["interrupted", "running"])(
    "keeps the microphone closed when it ends with a kept mute and a context that is %s",
    async state => {
      const env = await startMutedBeforeInterruption();
      env.setContextState(state);

      env.track.end();
      await env.tap();
      env.setContextState("running");
      await env.tap();

      expect(env.getUserMedia).not.toHaveBeenCalled();
      expect(env.onError).toHaveBeenCalledExactlyOnceWith(LOST_WHILE_MUTED);
      expect(env.waitsForGesture()).toBe(false);
      await env.input.close();
    }
  );

  it("waits for a tap when a track muted during an interruption ends much later", async () => {
    const clock = useClock();
    const env = await startInput();
    env.interruptTrack(env.track);
    clock.advance(600_000);

    env.track.end();
    await flush();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(env.waitsForGesture()).toBe(true);

    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it.each(["running", "interrupted"])(
    "reopens an unplugged microphone that was unmuted first while the context is %s",
    async state => {
      const env = await startMuted(600_000);
      env.setContextState(state);
      env.track.setMuted(false);

      env.track.end();
      await flush();
      expect(env.getUserMedia).toHaveBeenCalledOnce();
      expect(env.onError).not.toHaveBeenCalled();
      await env.input.close();
    }
  );

  it("does not reopen the microphone by itself when the unmute comes after the unplug", async () => {
    const env = await startMuted(600_000);

    env.track.end();
    env.track.setMuted(false);
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(env.onError).toHaveBeenCalledExactlyOnceWith(LOST_WHILE_MUTED);
    await env.input.close();
  });

  it("opens the microphone the app chooses after an unplug while muted, and recovers it later", async () => {
    const env = await startMuted(600_000);
    const laptop = streamFor("laptop");
    env.getUserMedia.mockResolvedValueOnce(laptop.stream);
    env.track.end();

    await env.input.setDevice({ inputDeviceId: "laptop" });
    expect(env.audioContext.createMediaStreamSource).toHaveBeenLastCalledWith(
      laptop.stream
    );

    laptop.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.onError).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it("keeps each microphone closed when it is unplugged while muted, before or after sound", async () => {
    const env = await startMuted(0);
    const second = streamFor("second");
    const third = streamFor("third");
    env.getUserMedia
      .mockResolvedValueOnce(second.stream)
      .mockResolvedValueOnce(third.stream);

    env.track.end();
    await flush();
    second.track.setMuted(true);
    env.clock.advance(1001);
    second.track.end();
    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    await env.input.setDevice({ inputDeviceId: "third" });
    env.sendVolume(0.5);
    third.track.setMuted(true);
    env.clock.advance(1001);
    third.track.end();
    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.onError.mock.calls).toEqual([
      [LOST_WHILE_MUTED],
      [LOST_WHILE_MUTED],
    ]);
    await env.input.close();
  });

  it("leaves the report to an app switch that is already running", async () => {
    const env = await startMuted(600_000);
    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValue(gate.promise);

    const switching = env.input.setDevice({ inputDeviceId: "laptop" });
    env.track.end();
    gate.resolve(streamFor("laptop").stream);
    await switching;

    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.onError).not.toHaveBeenCalled();
    await env.input.close();
  });

  it("does not report a muted track that ends because permission was denied", async () => {
    const env = await startMuted(600_000);
    env.permissions.state = "denied";

    env.track.end();
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(env.onError).not.toHaveBeenCalled();
    await env.input.close();
  });

  function reopenedTracks(env: Awaited<ReturnType<typeof startInput>>) {
    const tracks: FakeTrack[] = [];
    env.getUserMedia.mockImplementation(async () => {
      const { stream, track } = streamFor("mic-1");
      tracks.push(track);
      return stream;
    });
    return tracks;
  }

  it("reopens a track that ends right after a mute, and retries on a tap", async () => {
    const env = await startInput();
    env.getUserMedia
      .mockRejectedValueOnce(failure("NotReadableError"))
      .mockResolvedValueOnce(streamFor("mic-1").stream);

    env.track.setMuted(true);
    env.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.waitsForGesture()).toBe(true);

    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("keeps waiting for a gesture when the new track arrives muted", async () => {
    const env = await startInput();
    const muted = streamFor("mic-1");
    muted.track.muted = true;
    env.getUserMedia
      .mockResolvedValueOnce(muted.stream)
      .mockResolvedValueOnce(streamFor("mic-1").stream);

    env.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.waitsForGesture()).toBe(true);

    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("reports one failure per outage, and again when the error name changes", async () => {
    const env = await startInput();
    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));

    env.track.end();
    await flush();
    await env.tap();
    await env.tap();
    expect(env.onError).toHaveBeenCalledExactlyOnceWith(
      "Failed to recover input device:",
      expect.objectContaining({ name: "NotReadableError" })
    );

    env.getUserMedia.mockRejectedValue(failure("NotAllowedError"));
    await env.tap();
    expect(env.onError).toHaveBeenCalledTimes(2);

    const next = streamFor("mic-1");
    env.getUserMedia.mockResolvedValueOnce(next.stream);
    await env.tap();
    expect(env.waitsForGesture()).toBe(false);

    env.interruptTrack(next.track);
    await env.tap();
    expect(env.onError).toHaveBeenCalledTimes(3);
    await env.input.close();
  });

  it("retries a track that keeps ending once, then waits for a gesture", async () => {
    const env = await startInput();
    env.getUserMedia.mockImplementation(async () => {
      const { stream, track } = streamFor("mic-1");
      setTimeout(() => track.end(), 0);
      return stream;
    });

    env.track.end();
    await new Promise(resolve => setTimeout(resolve, 100));
    env.sendVolume(0);
    env.sendVolume(0.5);
    expect(env.getUserMedia).toHaveBeenCalledTimes(1);
    expect(env.waitsForGesture()).toBe(true);

    await env.tap();
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.waitsForGesture()).toBe(true);
    await env.input.close();
  });

  it("recovers at once again after the new track has delivered sound", async () => {
    const env = await startInput();
    const second = streamFor("mic-1");
    env.getUserMedia
      .mockResolvedValueOnce(second.stream)
      .mockResolvedValueOnce(streamFor("mic-1").stream);

    env.track.end();
    await flush();
    env.sendVolume(0.5);

    second.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("stops reopening a track that keeps ending shortly after its first sound", async () => {
    const env = await startInput();
    const tracks = reopenedTracks(env);

    env.track.end();
    await flush();
    for (let round = 0; round < 10; round++) {
      env.sendVolume(0.5);
      tracks.at(-1)?.end();
      await flush();
    }

    expect(env.getUserMedia).toHaveBeenCalledTimes(3);
    expect(env.waitsForGesture()).toBe(true);
    await env.changeDevices();
    expect(env.getUserMedia).toHaveBeenCalledTimes(3);
    await env.input.close();
  });

  async function exhaustReopens() {
    const clock = useClock();
    const env = await startInput();
    const tracks = reopenedTracks(env);
    const playThenEnd = async (ms: number) => {
      env.sendVolume(0.5);
      clock.advance(ms);
      tracks.at(-1)?.end();
      await flush();
    };
    env.track.end();
    await flush();
    for (let round = 0; round < 3; round++) await playThenEnd(3000);
    expect(env.getUserMedia).toHaveBeenCalledTimes(3);
    env.getUserMedia.mockClear();
    return { ...env, clock, tracks, playThenEnd };
  }

  it.each([
    [3000, 3],
    [3001, 6],
  ])(
    "allows %i ms old reopened tracks to end before counting a new loss",
    async (age, opens) => {
      const clock = useClock();
      const env = await startInput();
      const tracks = reopenedTracks(env);
      env.track.end();
      await flush();

      for (const ms of [0, 0, age, 0, 0, 0]) {
        env.sendVolume(0.5);
        clock.advance(ms);
        tracks.at(-1)?.end();
        await flush();
      }
      expect(env.getUserMedia).toHaveBeenCalledTimes(opens);
      await env.input.close();
    }
  );

  it("reopens at once again when a tapped microphone is unplugged much later", async () => {
    const env = await exhaustReopens();
    await env.tap();
    await env.playThenEnd(600_000);
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it.each(["tap", "app switch"])(
    "allows three more automatic reopens after this reset: %s",
    async reset => {
      const env = await exhaustReopens();
      if (reset === "tap") await env.tap();
      else await env.input.setDevice({ inputDeviceId: "mic-1" });
      expect(env.getUserMedia).toHaveBeenCalledOnce();

      for (let round = 0; round < 10; round++) await env.playThenEnd(0);
      expect(env.getUserMedia).toHaveBeenCalledTimes(4);
      expect(env.waitsForGesture()).toBe(true);
      await env.input.close();
    }
  );

  it("does not allow more reopens after a key press or a failed app switch", async () => {
    const env = await exhaustReopens();
    await env.pressKey();
    env.getUserMedia.mockRejectedValueOnce(failure("NotReadableError"));
    await expect(env.input.setDevice()).rejects.toThrow("capture failed");
    await env.changeDevices();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.waitsForGesture()).toBe(true);
    await env.input.close();
  });

  it("keeps the count when a reopened track is muted and unmuted", async () => {
    const env = await startInput();
    const tracks = reopenedTracks(env);
    env.track.end();
    await flush();

    for (let round = 0; round < 10; round++) {
      tracks.at(-1)?.setMuted(true);
      tracks.at(-1)?.setMuted(false);
      env.sendVolume(0.5);
      tracks.at(-1)?.end();
      await flush();
    }
    expect(env.getUserMedia).toHaveBeenCalledTimes(3);
    await env.input.close();
  });

  it("reopens a track that ends soon after the session starts and a mute was lifted", async () => {
    const env = await startInput();
    reopenedTracks(env);
    env.track.setMuted(true);
    env.track.setMuted(false);
    env.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("limits reopens the same way while the app has muted the input", async () => {
    const env = await startInput();
    await env.input.setMuted(true);
    const tracks = reopenedTracks(env);
    env.track.end();
    await flush();
    for (let round = 0; round < 10; round++) {
      env.sendVolume(0.5);
      tracks.at(-1)?.end();
      await flush();
    }
    expect(env.getUserMedia).toHaveBeenCalledTimes(3);
    expect(env.input.isMuted()).toBe(true);
    await env.input.close();
  });

  it("leaves no timer or reopen behind when closed soon after a reopen", async () => {
    const env = await startInput();
    const tracks = reopenedTracks(env);
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    env.track.end();
    await vi.advanceTimersByTimeAsync(0);
    env.sendVolume(0.5);
    expect(tracks).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);

    await env.input.close();
    tracks[0]?.end();
    navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
    document.dispatchEvent(new Event("click"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(env.getUserMedia).toHaveBeenCalledOnce();
  });

  it("does not report again when a reopened track ends before any sound", async () => {
    const env = await startInput();
    const second = streamFor("mic-1");
    env.getUserMedia
      .mockRejectedValueOnce(failure("NotReadableError"))
      .mockResolvedValueOnce(second.stream)
      .mockRejectedValue(failure("NotReadableError"));

    env.track.end();
    await flush();
    await env.tap();
    second.track.end();
    await env.tap();

    expect(env.getUserMedia.mock.calls.length).toBeGreaterThan(2);
    expect(env.onError).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it("does not interfere with a switch the app started", async () => {
    const env = await startInput();
    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValue(gate.promise);

    env.interruptTrack(env.track);
    const switching = env.input.setDevice({ inputDeviceId: "headset" });
    await env.tap();
    env.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    gate.resolve(streamFor("headset").stream);
    await switching;
    expect(env.onError).not.toHaveBeenCalled();
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  function startSwitch(env: Awaited<ReturnType<typeof startInput>>) {
    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValueOnce(gate.promise);
    const switching = env.input.setDevice({ inputDeviceId: "headset" });
    const rejected = expect(switching).rejects.toThrow("capture failed");
    return {
      async fail() {
        gate.resolve(Promise.reject(failure("NotReadableError")));
        await rejected;
        await flush();
      },
      async succeed(stream: MediaStream) {
        rejected.catch(() => {});
        gate.resolve(stream);
        await switching;
      },
    };
  }

  function requestedDevices(env: Awaited<ReturnType<typeof startInput>>) {
    return env.getUserMedia.mock.calls.map(([constraints]) => {
      const { deviceId } = constraints!.audio as MediaTrackConstraints;
      return (deviceId as { exact: string } | undefined)?.exact;
    });
  }

  it("reopens a track that ended during a failed app switch", async () => {
    const env = await startInput();
    const appSwitch = startSwitch(env);
    unplugged(env);

    env.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    await appSwitch.fail();
    expect(requestedDevices(env)).toEqual(["headset", "mic-1", undefined]);
    expect(env.audioContext.createMediaStreamSource).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "built-in" })
    );
    expect(env.onError).toHaveBeenCalledExactlyOnceWith(
      "Failed to switch input device:",
      expect.objectContaining({ name: "NotReadableError" })
    );
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("retries once after a failed app switch, then waits for a gesture", async () => {
    const env = await startInput();
    const appSwitch = startSwitch(env);
    env.getUserMedia.mockImplementation(async () => {
      throw failure("NotReadableError");
    });

    env.track.end();
    env.track.end();
    await appSwitch.fail();
    expect(requestedDevices(env)).toEqual(["headset", "mic-1"]);

    await expect(
      env.input.setDevice({ inputDeviceId: "laptop" })
    ).rejects.toThrow("capture failed");
    await flush();
    expect(requestedDevices(env)).toEqual(["headset", "mic-1", "laptop"]);

    await env.tap();
    expect(env.getUserMedia).toHaveBeenCalledTimes(4);
    expect(env.onError.mock.calls.map(([message]) => message)).toEqual([
      "Failed to switch input device:",
      "Failed to recover input device:",
      "Failed to switch input device:",
    ]);
    expect(env.waitsForGesture()).toBe(true);
    await env.input.close();
  });

  it("retries after a failed app switch when the track ended before it, while the context was stopped", async () => {
    const env = await startInput();
    const resumed = deferred<void>();
    env.audioContext.resume.mockReturnValue(resumed.promise);
    env.setContextState("suspended");
    env.track.end();
    const appSwitch = startSwitch(env);
    unplugged(env);

    env.setContextState("running");
    resumed.resolve();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    await appSwitch.fail();
    expect(requestedDevices(env)).toEqual(["headset", "mic-1", undefined]);
    await env.input.close();
  });

  it("does not reopen the new microphone when a later app switch fails", async () => {
    const env = await startInput();
    const headset = streamFor("headset");
    const appSwitch = startSwitch(env);
    env.track.end();
    await appSwitch.succeed(headset.stream);

    headset.track.setMuted(true);
    await startSwitch(env).fail();
    expect(requestedDevices(env)).toEqual(["headset", "headset"]);
    expect(headset.track.stop).not.toHaveBeenCalled();
    await env.input.close();
  });

  it("keeps a microphone lost while muted closed after a failed app switch", async () => {
    const env = await startInput();
    const now = vi.spyOn(performance, "now");
    try {
      now.mockReturnValue(0);
      env.track.setMuted(true);
      now.mockReturnValue(600_000);
      const appSwitch = startSwitch(env);
      env.track.end();
      await appSwitch.fail();

      expect(env.getUserMedia).toHaveBeenCalledOnce();
      expect(env.onError).toHaveBeenCalledOnce();
    } finally {
      now.mockRestore();
      await env.input.close();
    }
  });

  it("does not retry when closed before the app switch fails", async () => {
    const env = await startInput();
    const appSwitch = startSwitch(env);

    env.track.end();
    await env.input.close();
    await appSwitch.fail();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
  });

  it.each(["resolves", "rejects"])(
    "leaves nothing open when closed before the retry %s",
    async outcome => {
      const env = await startInput();
      const appSwitch = startSwitch(env);
      const retry = deferred<MediaStream>();
      const reopened = streamFor("mic-1");
      env.getUserMedia.mockReturnValueOnce(retry.promise);

      env.track.end();
      await appSwitch.fail();
      expect(env.getUserMedia).toHaveBeenCalledTimes(2);

      await env.input.close();
      retry.resolve(
        outcome === "resolves"
          ? reopened.stream
          : Promise.reject(failure("OverconstrainedError"))
      );
      await flush();
      expect(env.getUserMedia).toHaveBeenCalledTimes(2);
      expect(reopened.track.stop).toHaveBeenCalledTimes(
        outcome === "resolves" ? 1 : 0
      );
      expect(env.onError).toHaveBeenCalledOnce();
    }
  );

  it.each(["resolves", "rejects"])(
    "runs a second app switch after the retry %s",
    async outcome => {
      const env = await startInput();
      const appSwitch = startSwitch(env);
      const retry = deferred<MediaStream>();
      const laptop = streamFor("laptop");
      env.getUserMedia
        .mockReturnValueOnce(retry.promise)
        .mockResolvedValueOnce(laptop.stream);

      env.track.end();
      await appSwitch.fail();
      const second = env.input.setDevice({ inputDeviceId: "laptop" });
      await flush();
      expect(requestedDevices(env)).toEqual(["headset", "mic-1"]);

      retry.resolve(
        outcome === "resolves"
          ? streamFor("mic-1").stream
          : Promise.reject(failure("NotReadableError"))
      );
      await second;
      expect(env.audioContext.createMediaStreamSource).toHaveBeenLastCalledWith(
        laptop.stream
      );
      expect(laptop.track.stop).not.toHaveBeenCalled();
      expect(env.waitsForGesture()).toBe(false);
      await env.input.close();
    }
  );

  it.each(["mute", "end"])(
    "leaves the microphone alone on key presses after a track %s, but not on a tap",
    async loss => {
      const env = await startInput();
      env.getUserMedia.mockImplementation(async () => {
        const { stream, track } = streamFor("mic-1");
        track.muted = true;
        return stream;
      });

      if (loss === "mute") {
        env.interruptTrack(env.track);
      } else {
        env.track.end();
      }
      await flush();
      env.getUserMedia.mockClear();

      await env.pressKey();
      await env.pressKey();
      expect(env.getUserMedia).not.toHaveBeenCalled();
      expect(env.waitsForGesture()).toBe(true);

      await env.tap();
      expect(env.getUserMedia).toHaveBeenCalledOnce();
      await env.input.close();
    }
  );

  it("resumes the context on a key press", async () => {
    const env = await startInput();

    env.setContextState("interrupted");
    env.audioContext.resume.mockClear();
    await env.pressKey();
    expect(env.audioContext.resume).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it.each(["resolves", "rejects"])(
    "runs an app switch after a pending reset %s",
    async outcome => {
      const env = await startInput();
      const gate = deferred<MediaStream>();
      const reopened = streamFor("mic-1");
      const headset = streamFor("headset");
      env.getUserMedia
        .mockReturnValueOnce(gate.promise)
        .mockResolvedValueOnce(headset.stream);

      env.track.end();
      const switching = env.input.setDevice({ inputDeviceId: "headset" });
      await env.tap();
      expect(env.getUserMedia).toHaveBeenCalledOnce();

      gate.resolve(
        outcome === "resolves"
          ? reopened.stream
          : Promise.reject(failure("NotReadableError"))
      );
      await switching;

      expect(env.getUserMedia).toHaveBeenCalledTimes(2);
      expect(env.audioContext.createMediaStreamSource).toHaveBeenLastCalledWith(
        headset.stream
      );
      expect(headset.track.stop).not.toHaveBeenCalled();
      expect(reopened.track.stop).toHaveBeenCalledTimes(
        outcome === "resolves" ? 1 : 0
      );
      expect(env.waitsForGesture()).toBe(false);
      await env.input.close();
    }
  );

  it("lets one of two app switches through after a pending reset", async () => {
    const env = await startInput();
    const gate = deferred<MediaStream>();
    env.getUserMedia
      .mockReturnValueOnce(gate.promise)
      .mockResolvedValueOnce(streamFor("headset").stream);

    env.track.end();
    const first = env.input.setDevice({ inputDeviceId: "headset" });
    const second = env.input.setDevice({ inputDeviceId: "laptop" });
    gate.resolve(streamFor("mic-1").stream);

    await expect(second).rejects.toThrow("Input device is already being set");
    await first;
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.onError).not.toHaveBeenCalled();
    await env.input.close();
  });

  it("drops an app switch waiting for a reset when closed", async () => {
    const env = await startInput();
    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValue(gate.promise);

    env.track.end();
    const switching = env.input.setDevice({ inputDeviceId: "headset" });
    await env.input.close();
    gate.resolve(streamFor("mic-1").stream);
    await switching;
    expect(env.getUserMedia).toHaveBeenCalledOnce();
  });

  function unplugged(env: Awaited<ReturnType<typeof startInput>>) {
    env.getUserMedia.mockImplementation(async constraints => {
      const { deviceId } = constraints!.audio as MediaTrackConstraints;
      if (deviceId) throw failure("OverconstrainedError");
      return streamFor("built-in").stream;
    });
  }

  it("falls back to the default microphone when the lost one is unplugged", async () => {
    const env = await startInput();
    unplugged(env);

    env.track.end();
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    expect(env.audioContext.createMediaStreamSource).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "built-in" })
    );
    expect(env.onError).not.toHaveBeenCalled();
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("retries on each device change until the unplugged microphone is gone", async () => {
    const env = await startInput();
    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));

    env.track.end();
    await flush();
    await env.changeDevices();
    expect(requestedDevices(env)).toEqual(["mic-1", "mic-1"]);

    unplugged(env);
    await env.changeDevices();
    expect(requestedDevices(env)).toEqual([
      "mic-1",
      "mic-1",
      "mic-1",
      undefined,
    ]);
    expect(env.onError).toHaveBeenCalledOnce();
    expect(env.waitsForGesture()).toBe(false);
    await env.input.close();
  });

  it("retries once after a failed reopen when devices changed during it", async () => {
    const env = await startInput();
    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValueOnce(gate.promise);

    env.track.end();
    await env.changeDevices();
    await env.changeDevices();
    expect(env.getUserMedia).toHaveBeenCalledOnce();

    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));
    gate.resolve(Promise.reject(failure("NotReadableError")));
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledTimes(2);
    await env.input.close();
  });

  it.each(["before", "after"])(
    "retries when devices change %s the reopened track ends without sound",
    async order => {
      const env = await startInput();
      const second = streamFor("mic-1");
      env.getUserMedia.mockResolvedValueOnce(second.stream);
      env.track.end();
      await flush();
      unplugged(env);

      if (order === "before") {
        await env.changeDevices();
        expect(env.getUserMedia).toHaveBeenCalledOnce();
        second.track.end();
        await flush();
      } else {
        second.track.end();
        await flush();
        expect(env.getUserMedia).toHaveBeenCalledOnce();
        await env.changeDevices();
      }

      expect(requestedDevices(env)).toEqual(["mic-1", "mic-1", undefined]);
      expect(env.onError).not.toHaveBeenCalled();
      await env.input.close();
    }
  );

  it("stops after two device change retries, even when each reopened track ends", async () => {
    const env = await startInput();
    env.getUserMedia.mockImplementation(async () => {
      const { stream, track } = streamFor("mic-1");
      setTimeout(() => {
        track.end();
        navigator.mediaDevices.dispatchEvent(new Event("devicechange"));
      }, 0);
      return stream;
    });

    env.track.end();
    await new Promise(resolve => setTimeout(resolve, 100));
    await env.changeDevices();
    expect(env.getUserMedia).toHaveBeenCalledTimes(3);
    expect(env.waitsForGesture()).toBe(true);
    await env.input.close();
  });

  it.each(["arrives muted", "is muted later", "was muted and unmuted"])(
    "does not retry on a device change when the reopened track %s",
    async mute => {
      const env = await startInput();
      const second = streamFor("mic-1");
      second.track.muted = mute === "arrives muted";
      env.getUserMedia.mockResolvedValueOnce(second.stream);
      env.track.end();
      await flush();

      if (mute !== "arrives muted") second.track.setMuted(true);
      if (mute === "was muted and unmuted") second.track.setMuted(false);
      await env.changeDevices();
      second.track.end();
      await env.changeDevices();
      expect(env.getUserMedia).toHaveBeenCalledOnce();
      await env.input.close();
    }
  );

  it("ignores device changes while the microphone works or is only muted", async () => {
    const env = await startInput();
    await env.changeDevices();
    env.interruptTrack(env.track);
    await env.changeDevices();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    env.track.setMuted(false);

    env.getUserMedia.mockResolvedValueOnce(streamFor("mic-1").stream);
    env.track.end();
    await flush();
    env.sendVolume(0.5);
    await env.changeDevices();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it("keeps a microphone unplugged while muted closed when devices change", async () => {
    const env = await startInput();
    const now = vi.spyOn(performance, "now");
    try {
      now.mockReturnValue(0);
      env.track.setMuted(true);
      now.mockReturnValue(600_000);
      env.track.end();
      await env.changeDevices();
      expect(env.getUserMedia).not.toHaveBeenCalled();
    } finally {
      now.mockRestore();
      await env.input.close();
    }
  });

  it("retries once when devices changed during a failed app switch", async () => {
    const env = await startInput();
    const appSwitch = startSwitch(env);
    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));

    env.track.end();
    await env.changeDevices();
    await appSwitch.fail();
    expect(requestedDevices(env)).toEqual(["headset", "mic-1"]);

    unplugged(env);
    await env.changeDevices();
    expect(requestedDevices(env).slice(2)).toEqual(["mic-1", undefined]);
    await env.input.close();
  });

  it("keeps the app's muted track when the context resumes after its switch", async () => {
    const env = await startInput();
    const resumed = deferred<void>();
    env.audioContext.resume.mockReturnValue(resumed.promise);
    env.setContextState("suspended");
    env.track.end();

    const headset = streamFor("headset");
    headset.track.muted = true;
    env.getUserMedia.mockResolvedValueOnce(headset.stream);
    await env.input.setDevice({ inputDeviceId: "headset" });

    env.setContextState("running");
    resumed.resolve();
    await flush();
    expect(requestedDevices(env)).toEqual(["headset"]);
    await env.input.close();
  });

  it("retries after a failed permission reset when devices changed during it", async () => {
    const env = await startInput();
    env.getUserMedia.mockRejectedValueOnce(failure("NotReadableError"));
    env.track.end();
    await flush();

    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValueOnce(gate.promise);
    env.permissions.addEventListener.mock.calls[0]?.[1]();
    await env.changeDevices();
    unplugged(env);
    gate.resolve(Promise.reject(failure("NotReadableError")));
    await flush();
    expect(requestedDevices(env).slice(2)).toEqual(["mic-1", undefined]);
    await env.input.close();
  });

  it("runs an app switch after the reset and its device change retry", async () => {
    const env = await startInput();
    const reset = deferred<MediaStream>();
    const retry = deferred<MediaStream>();
    const headset = streamFor("headset");
    env.getUserMedia
      .mockReturnValueOnce(reset.promise)
      .mockReturnValueOnce(retry.promise)
      .mockResolvedValueOnce(headset.stream);

    env.track.end();
    const switching = env.input.setDevice({ inputDeviceId: "headset" });
    await env.changeDevices();
    reset.resolve(Promise.reject(failure("NotReadableError")));
    await flush();
    expect(requestedDevices(env)).toEqual(["mic-1", "mic-1"]);

    retry.resolve(streamFor("mic-1").stream);
    await switching;
    expect(env.audioContext.createMediaStreamSource).toHaveBeenLastCalledWith(
      headset.stream
    );
    await env.input.close();
  });

  it("ignores device changes once closed", async () => {
    const env = await startInput();
    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));
    env.track.end();
    await flush();
    await env.input.close();
    env.audioContext.resume.mockClear();

    await env.changeDevices();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.audioContext.resume).not.toHaveBeenCalled();
  });

  it("does not fall back when an app asks for a missing microphone", async () => {
    const env = await startInput();
    unplugged(env);

    await expect(
      env.input.setDevice({ inputDeviceId: "headset" })
    ).rejects.toThrow("capture failed");
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    await env.input.close();
  });

  it("does not fall back once closed", async () => {
    const env = await startInput();
    const gate = deferred<MediaStream>();
    env.getUserMedia.mockReturnValue(gate.promise);

    env.track.end();
    await env.input.close();
    gate.resolve(Promise.reject(failure("OverconstrainedError")));
    await flush();
    expect(env.getUserMedia).toHaveBeenCalledOnce();
    expect(env.onError).not.toHaveBeenCalled();
  });

  it("reports every failed switch the app started", async () => {
    const env = await startInput();
    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));

    await expect(env.input.setDevice()).rejects.toThrow("capture failed");
    await expect(env.input.setDevice()).rejects.toThrow("capture failed");
    expect(env.onError.mock.calls.map(([message]) => message)).toEqual([
      "Failed to switch input device:",
      "Failed to switch input device:",
    ]);
    await env.input.close();
  });

  it("reports a failed reset after a permission change once", async () => {
    const env = await startInput();
    env.getUserMedia.mockRejectedValue(failure("NotReadableError"));

    env.permissions.addEventListener.mock.calls[0]?.[1]();
    await flush();
    expect(env.onError).toHaveBeenCalledExactlyOnceWith(
      "Failed to reset input device after permission change:",
      expect.objectContaining({ name: "NotReadableError" })
    );
    await env.input.close();
  });

  it("does not reopen the microphone while permission is denied", async () => {
    const env = await startInput();
    env.permissions.state = "denied";

    env.track.end();
    await env.tap();
    expect(env.getUserMedia).not.toHaveBeenCalled();
    expect(env.onError).not.toHaveBeenCalled();
    await env.input.close();
  });

  it("does not open the microphone when closed while the context resumes", async () => {
    const env = await startInput();
    const resumed = deferred<void>();
    env.audioContext.resume.mockReturnValue(resumed.promise);

    env.track.setMuted(true);
    env.setContextState("interrupted");
    await env.tap();
    await env.input.close();
    resumed.resolve();
    env.track.end();
    await env.tap();

    expect(env.waitsForGesture()).toBe(false);
    expect(env.audioContext.removeEventListener.mock.calls).toEqual(
      env.audioContext.addEventListener.mock.calls
    );
    expect(env.getUserMedia).not.toHaveBeenCalled();
  });
});
