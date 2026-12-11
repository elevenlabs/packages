import { describe, expect, it } from "vitest";
import { preliminaryAudioConstraints } from "./VoiceSessionSetup.js";

describe("preliminaryAudioConstraints", () => {
  it("asks for the default microphone as before when processing is on", () => {
    expect(preliminaryAudioConstraints({})).toBe(true);
    expect(
      preliminaryAudioConstraints({
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      })
    ).toBe(true);
  });

  // The permission stream stays open while the session opens the microphone,
  // so it must not hold the device with processing the session turned off.
  it("matches the session's processing when some of it is off", () => {
    expect(preliminaryAudioConstraints({ echoCancellation: false })).toEqual({
      echoCancellation: false,
      noiseSuppression: true,
      autoGainControl: true,
      voiceIsolation: true,
    });
    expect(preliminaryAudioConstraints({ noiseSuppression: false })).toEqual({
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: true,
      voiceIsolation: false,
    });
  });
});
