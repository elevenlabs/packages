const TARGET_DRAIN_MS = 320;
const MIN_INTERVAL_MS = 35;
const MAX_INTERVAL_MS = 130;

export interface DripFeeder {
  setTarget(text: string): void;
  flush(): void;
  cancel(): void;
}

/** Feeds the target text to `apply` a word at a time, faster when more words are waiting. */
export function createDripFeeder(apply: (text: string) => void): DripFeeder {
  let target = "";
  let displayed = "";
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const pendingWords = () =>
    target.slice(displayed.length).match(/\S+/g)?.length ?? 0;

  const show = (text: string) => {
    displayed = text;
    apply(text);
  };

  const schedule = () => {
    cancel();
    if (displayed === target) return;
    if (pendingWords() <= 1) {
      show(target);
      return;
    }
    const delay = TARGET_DRAIN_MS / pendingWords();
    timer = setTimeout(
      tick,
      Math.max(MIN_INTERVAL_MS, Math.min(MAX_INTERVAL_MS, delay))
    );
  };

  const tick = () => {
    timer = null;
    const rest = target.slice(displayed.length);
    const nextWord = /^\s*\S+\s*/.exec(rest)?.[0] ?? rest;
    show(displayed + nextWord);
    schedule();
  };

  return {
    setTarget(next) {
      target = next;
      if (!target.startsWith(displayed)) {
        let snapTo = Math.min(displayed.length, target.length);
        while (snapTo < target.length && !/\s/.test(target[snapTo])) snapTo++;
        show(target.slice(0, snapTo));
      }
      schedule();
    },
    flush() {
      cancel();
      if (displayed !== target) show(target);
    },
    cancel,
  };
}
