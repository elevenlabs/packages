import { describe, it, expect, vi, afterEach } from "vitest";

import { settleInOrder } from "./settleInOrder.js";

describe("settleInOrder", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts each step only after the previous one settles", async () => {
    const calls: string[] = [];
    let finishFirst = () => {};
    const first = new Promise<void>(resolve => {
      finishFirst = resolve;
    });

    const settled = settleInOrder([
      async () => {
        calls.push("first:start");
        await first;
        calls.push("first:end");
      },
      () => {
        calls.push("second");
      },
    ]);
    await Promise.resolve();
    expect(calls).toEqual(["first:start"]);

    finishFirst();
    await settled;
    expect(calls).toEqual(["first:start", "first:end", "second"]);
  });

  it("runs the remaining steps after a step rejects and rethrows its error", async () => {
    const failure = new Error("first failed");
    const second = vi.fn();

    await expect(
      settleInOrder([() => Promise.reject(failure), second])
    ).rejects.toBe(failure);
    expect(second).toHaveBeenCalledOnce();
  });

  it("runs the remaining steps after a step throws synchronously", async () => {
    const failure = new Error("first threw");
    const second = vi.fn();

    await expect(
      settleInOrder([
        () => {
          throw failure;
        },
        second,
      ])
    ).rejects.toBe(failure);
    expect(second).toHaveBeenCalledOnce();
  });

  it("throws an AggregateError with every failure in order when several steps fail", async () => {
    const first = new Error("first failed");
    const third = new Error("third failed");

    const error = await settleInOrder([
      () => Promise.reject(first),
      () => {},
      () => Promise.reject(third),
    ]).catch((error: unknown) => error);

    expect(error).toBeInstanceOf(AggregateError);
    expect(error).toHaveProperty("errors", [first, third]);
  });

  it("throws the first failure when AggregateError is unavailable", async () => {
    vi.stubGlobal("AggregateError", undefined);
    const first = new Error("first failed");

    await expect(
      settleInOrder([
        () => Promise.reject(first),
        () => Promise.reject(new Error("second failed")),
      ])
    ).rejects.toBe(first);
  });

  it("resolves when every step succeeds", async () => {
    await expect(settleInOrder([() => {}, async () => {}])).resolves.toBe(
      undefined
    );
  });
});
