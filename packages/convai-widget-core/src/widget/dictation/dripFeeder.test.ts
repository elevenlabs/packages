import { describe, it, expect, vi, afterEach } from "vitest";
import { createDripFeeder } from "./dripFeeder";

describe("createDripFeeder", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reveals a backlog one word at a time and snaps past corrections", () => {
    vi.useFakeTimers();
    const shown: string[] = [];
    const feeder = createDripFeeder(text => shown.push(text));

    feeder.setTarget("one two three");
    expect(shown).toEqual([]);
    vi.runAllTimers();
    expect(shown).toEqual(["one ", "one two ", "one two three"]);

    feeder.setTarget("won two three four");
    expect(shown.at(-1)).toBe("won two three four");
  });

  it("shows the whole target on flush", () => {
    vi.useFakeTimers();
    const shown: string[] = [];
    const feeder = createDripFeeder(text => shown.push(text));

    feeder.setTarget("one two three");
    feeder.flush();
    expect(shown).toEqual(["one two three"]);
    vi.runAllTimers();
    expect(shown).toEqual(["one two three"]);
  });
});
