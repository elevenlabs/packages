import { ReadonlySignal, useSignal, useSignalEffect } from "@preact/signals";
import { useCallback } from "preact/hooks";

// Pins an element to the visible area, which iOS shrinks and scrolls for the keyboard
export function useVisualViewportFit(active: ReadonlySignal<boolean>) {
  const element = useSignal<HTMLElement | null>(null);

  useSignalEffect(() => {
    const target = element.value;
    const viewport = window.visualViewport;
    if (!active.value || !target || !viewport) {
      return;
    }

    const update = () => {
      target.style.setProperty("--el-viewport-top", `${viewport.offsetTop}px`);
      target.style.setProperty("--el-viewport-height", `${viewport.height}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      target.style.removeProperty("--el-viewport-top");
      target.style.removeProperty("--el-viewport-height");
    };
  });

  return useCallback(
    (target: HTMLElement | null) => {
      element.value = target;
    },
    [element]
  );
}
