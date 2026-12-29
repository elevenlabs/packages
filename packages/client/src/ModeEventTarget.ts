import type {
  PlaybackEventTarget,
  PlaybackListener,
} from "./OutputController.js";
import type { Mode } from "./types.js";

export type ModeListener = (mode: Mode) => void;

// Tells a voice conversation whether the agent is speaking or listening,
// whichever connection type the audio arrives over
export type ModeEventTarget = {
  addListener(listener: ModeListener): void;
  removeListener(listener: ModeListener): void;
};

export class ModeEmitter implements ModeEventTarget {
  private readonly listeners = new Set<ModeListener>();

  public addListener(listener: ModeListener): void {
    this.listeners.add(listener);
  }

  public removeListener(listener: ModeListener): void {
    this.listeners.delete(listener);
  }

  public emit(mode: Mode): void {
    for (const listener of this.listeners) {
      listener(mode);
    }
  }
}

/**
 * Derives the mode from an output's playback: speaking while it has audio to
 * play, listening once its buffer has drained.
 */
export function modeEventsFromPlayback(playback: PlaybackEventTarget): {
  modeEventTarget: ModeEventTarget;
  detach: () => void;
} {
  const emitter = new ModeEmitter();
  const listener: PlaybackListener = event => {
    if (event.data.type === "process") {
      emitter.emit(event.data.finished ? "listening" : "speaking");
    }
  };
  playback.addListener(listener);
  return {
    modeEventTarget: emitter,
    detach: () => playback.removeListener(listener),
  };
}
