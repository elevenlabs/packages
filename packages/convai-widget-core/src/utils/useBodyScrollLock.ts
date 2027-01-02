import { ReadonlySignal, useSignalEffect } from "@preact/signals";

// Shared so the page stays pinned until the last open sheet lets go
let lockCount = 0;
let unlock: (() => void) | null = null;

function lockBody() {
  const { style } = document.body;
  const scrollY = window.scrollY;
  const locked = {
    position: "fixed",
    top: `${-scrollY}px`,
    left: "0",
    right: "0",
  };
  const saved = Object.keys(locked).map(property => ({
    property,
    value: style.getPropertyValue(property),
    priority: style.getPropertyPriority(property),
  }));
  for (const [property, value] of Object.entries(locked)) {
    style.setProperty(property, value, "important");
  }

  return () => {
    for (const { property, value, priority } of saved) {
      style.setProperty(property, value, priority);
    }
    window.scrollTo({ top: scrollY, behavior: "instant" });
  };
}

// Pins the page so iOS has nothing to scroll behind the sheet when the keyboard opens
export function useBodyScrollLock(active: ReadonlySignal<boolean>) {
  useSignalEffect(() => {
    if (!active.value) {
      return;
    }

    if (lockCount++ === 0) {
      unlock = lockBody();
    }
    return () => {
      if (--lockCount === 0) {
        unlock?.();
        unlock = null;
      }
    };
  });
}
