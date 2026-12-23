import { afterEach, describe, expect, it, vi } from "vitest";

const { isIosDevice } = vi.hoisted(() => ({
  isIosDevice: vi.fn(() => false),
}));

vi.mock("./compatibility.js", () => ({
  isAndroidDevice: () => false,
  isIosDevice,
}));

vi.mock("../../utils/ConnectionFactory.js", () => ({
  createConnection: vi.fn().mockRejectedValue(new Error("stop after mic")),
}));

import type { Options } from "../../BaseConversation.js";
import { webSessionSetup } from "./VoiceSessionSetup.js";

function installMediaDevices(...failures: unknown[]) {
  const track = { stop: vi.fn() };
  const getUserMedia = vi.fn();
  failures.forEach(failure => getUserMedia.mockRejectedValueOnce(failure));
  getUserMedia.mockResolvedValue({ getTracks: () => [track] });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  return { getUserMedia, track };
}

async function runSetup(options: Partial<Options>) {
  await expect(
    webSessionSetup({ useWakeLock: false, ...options } as Options)
  ).rejects.toThrow("stop after mic");
}

describe("webSessionSetup preliminary microphone request", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    isIosDevice.mockReturnValue(false);
  });

  it("asks for the chosen input device when inputDeviceId is set", async () => {
    const { getUserMedia, track } = installMediaDevices();

    await runSetup({ inputDeviceId: "built-in-mic" });

    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { deviceId: { exact: "built-in-mic" } },
    });
    expect(track.stop).toHaveBeenCalledOnce();
  });

  it("asks for the chosen input device as ideal on iOS", async () => {
    isIosDevice.mockReturnValue(true);
    const { getUserMedia } = installMediaDevices();

    await runSetup({ inputDeviceId: "built-in-mic" });

    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { deviceId: { ideal: "built-in-mic" } },
    });
  });

  it.each([
    ["a DOMException", new DOMException("", "OverconstrainedError")],
    ["a plain error object", { name: "OverconstrainedError" }],
  ])(
    "falls back to the default microphone when the chosen device is overconstrained as %s",
    async (_, failure) => {
      const { getUserMedia, track } = installMediaDevices(failure);

      await runSetup({ inputDeviceId: "unplugged-mic" });

      expect(getUserMedia).toHaveBeenNthCalledWith(1, {
        audio: { deviceId: { exact: "unplugged-mic" } },
      });
      expect(getUserMedia).toHaveBeenNthCalledWith(2, { audio: true });
      expect(track.stop).toHaveBeenCalledOnce();
    }
  );

  it.each([
    new DOMException("", "NotAllowedError"),
    new DOMException("", "NotFoundError"),
    new Error("boom"),
    null,
  ])("rethrows %s without retrying", async failure => {
    const { getUserMedia } = installMediaDevices(failure);

    await expect(
      webSessionSetup({
        useWakeLock: false,
        inputDeviceId: "built-in-mic",
      } as Options)
    ).rejects.toBe(failure);

    expect(getUserMedia).toHaveBeenCalledOnce();
  });

  it("rethrows when the fallback request also fails", async () => {
    const denied = new DOMException("", "NotAllowedError");
    const { getUserMedia } = installMediaDevices(
      new DOMException("", "OverconstrainedError"),
      denied
    );

    await expect(
      webSessionSetup({
        useWakeLock: false,
        inputDeviceId: "unplugged-mic",
      } as Options)
    ).rejects.toBe(denied);

    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it("asks for the default microphone when inputDeviceId is not set", async () => {
    const { getUserMedia } = installMediaDevices();

    await runSetup({});

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
  });

  it("asks for the default microphone when inputDeviceId is empty", async () => {
    const { getUserMedia } = installMediaDevices();

    await runSetup({ inputDeviceId: "" });

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
  });
});
