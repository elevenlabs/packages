import { describe, it, expect, vi } from "vitest";

import { ModeEmitter, modeEventsFromPlayback } from "./ModeEventTarget.js";
import type {
  PlaybackEventTarget,
  PlaybackListener,
  PlaybackStateEvent,
} from "./OutputController.js";

function createPlayback() {
  const listeners = new Set<PlaybackListener>();
  const target: PlaybackEventTarget = {
    addListener: listener => listeners.add(listener),
    removeListener: listener => listeners.delete(listener),
  };
  const dispatch = (data: PlaybackStateEvent["data"]) => {
    for (const listener of listeners) {
      listener({ data } as PlaybackStateEvent);
    }
  };
  return { target, listeners, dispatch };
}

describe("ModeEmitter", () => {
  it("passes each mode to every listener until it is removed", () => {
    const emitter = new ModeEmitter();
    const first = vi.fn();
    const second = vi.fn();
    emitter.addListener(first);
    emitter.addListener(second);

    emitter.emit("speaking");
    emitter.removeListener(first);
    emitter.emit("listening");

    expect(first.mock.calls).toEqual([["speaking"]]);
    expect(second.mock.calls).toEqual([["speaking"], ["listening"]]);
  });
});

describe("modeEventsFromPlayback", () => {
  it("is speaking while audio plays and listening once it has finished", () => {
    const playback = createPlayback();
    const { modeEventTarget } = modeEventsFromPlayback(playback.target);
    const listener = vi.fn();
    modeEventTarget.addListener(listener);

    playback.dispatch({ type: "process", finished: false });
    playback.dispatch({ type: "process", finished: true });

    expect(listener.mock.calls).toEqual([["speaking"], ["listening"]]);
  });

  it("ignores the start of a chunk", () => {
    const playback = createPlayback();
    const { modeEventTarget } = modeEventsFromPlayback(playback.target);
    const listener = vi.fn();
    modeEventTarget.addListener(listener);

    playback.dispatch({ type: "chunk_start", event_id: 1 });

    expect(listener).not.toHaveBeenCalled();
  });

  it("stops listening to playback when detached", () => {
    const playback = createPlayback();
    const { modeEventTarget, detach } = modeEventsFromPlayback(playback.target);
    const listener = vi.fn();
    modeEventTarget.addListener(listener);

    detach();
    playback.dispatch({ type: "process", finished: false });

    expect(playback.listeners.size).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });
});
