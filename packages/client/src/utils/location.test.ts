import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getLivekitUrlForLocation,
  getOriginForLocation,
  parseLocation,
} from "./location.js";

describe("location", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ["us", "wss://api.elevenlabs.io", "wss://livekit.rtc.elevenlabs.io"],
    ["global", "wss://api.elevenlabs.io", "wss://livekit.rtc.elevenlabs.io"],
    [
      "eu-residency",
      "wss://api.eu.residency.elevenlabs.io",
      "wss://livekit.rtc.eu.residency.elevenlabs.io",
    ],
    [
      "in-residency",
      "wss://api.in.residency.elevenlabs.io",
      "wss://livekit.rtc.in.residency.elevenlabs.io",
    ],
    [
      "sg-residency",
      "wss://api.sg.residency.elevenlabs.io",
      "wss://livekit.rtc.sg.residency.elevenlabs.io",
    ],
  ])("resolves %s", (input, origin, livekitUrl) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const location = parseLocation(input);

    expect(location).toBe(input);
    expect(getOriginForLocation(location)).toBe(origin);
    expect(getLivekitUrlForLocation(location)).toBe(livekitUrl);
    expect(warn).not.toHaveBeenCalled();
  });

  it("defaults to us when no location is given", () => {
    expect(parseLocation()).toBe("us");
  });

  it("falls back to us and warns for an unknown location", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(parseLocation("xx-residency")).toBe("us");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
