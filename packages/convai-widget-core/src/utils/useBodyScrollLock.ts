import { ReadonlySignal, useSignalEffect } from "@preact/signals";

// Pins the page so iOS has nothing to scroll behind the sheet when the keyboard opens
export function useBodyScrollLock(active: ReadonlySignal<boolean>) {
  useSignalEffect(() => {
    if (!active.value) {
      return;
    }

    const { style } = document.body;
    const scrollY = window.scrollY;
    const previous = style.cssText;
    style.setProperty("position", "fixed", "important");
    style.setProperty("top", `${-scrollY}px`, "important");
    style.setProperty("left", "0", "important");
    style.setProperty("right", "0", "important");

    return () => {
      style.cssText = previous;
      window.scrollTo({ top: scrollY, behavior: "instant" });
    };
  });
}
