import { afterEach, describe, expect, it, vi } from "vitest";

const evaluated = vi.hoisted(() => ({ count: 0 }));

vi.mock("livekit-client", () => {
  evaluated.count += 1;
  return { Room: class Room {} };
});

describe("loading livekit-client", () => {
  afterEach(() => {
    vi.resetModules();
    evaluated.count = 0;
  });

  // The point of the change: apps that never start a WebRTC session must not
  // pay for livekit-client, which is most of the package's size.
  it("doesn't load livekit-client when the package is imported", async () => {
    await import("../index.js");
    await import("../platform/web/index.js");
    expect(evaluated.count).toBe(0);
  });

  it("loads it once, on demand", async () => {
    const { loadLiveKit, liveKit } = await import("./livekit.js");
    expect(() => liveKit()).toThrow(/not loaded/);

    const [first, second] = await Promise.all([loadLiveKit(), loadLiveKit()]);

    expect(first).toBe(second);
    expect(liveKit()).toBe(first);
    expect(evaluated.count).toBe(1);
  });

  it("can retry after a failed load", async () => {
    vi.doMock("livekit-client", () => {
      throw new Error("chunk failed to load");
    });
    const { loadLiveKit } = await import("./livekit.js");
    await expect(loadLiveKit()).rejects.toThrow();

    vi.doMock("livekit-client", () => ({ Room: class Room {} }));
    await expect(loadLiveKit()).resolves.toHaveProperty("Room");
  });
});
