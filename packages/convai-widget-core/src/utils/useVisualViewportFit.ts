import { ReadonlySignal, useSignal, useSignalEffect } from "@preact/signals";
import { useCallback } from "preact/hooks";

function isTyping(target: HTMLElement) {
  const root = target.getRootNode() as Document | ShadowRoot;
  const focused = root.activeElement;
  return focused instanceof HTMLTextAreaElement && target.contains(focused);
}

// Pins an element to the visible area, which iOS shrinks and scrolls for the keyboard
export function useVisualViewportFit(active: ReadonlySignal<boolean>) {
  const element = useSignal<HTMLElement | null>(null);

  useSignalEffect(() => {
    const target = element.value;
    const viewport = window.visualViewport;
    if (!active.value || !target || !viewport) {
      return;
    }

    const clear = () => {
      target.style.removeProperty("--el-viewport-top");
      target.style.removeProperty("--el-viewport-height");
    };
    const update = () => {
      // iOS reports the keyboard closing late, so fill the screen as typing ends
      if (!isTyping(target)) {
        clear();
        return;
      }
      target.style.setProperty("--el-viewport-top", `${viewport.offsetTop}px`);
      target.style.setProperty("--el-viewport-height", `${viewport.height}px`);
    };
    let frame = 0;
    const updateOnceFocusSettles = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    target.addEventListener("focusin", update);
    target.addEventListener("focusout", updateOnceFocusSettles);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      target.removeEventListener("focusin", update);
      target.removeEventListener("focusout", updateOnceFocusSettles);
      clear();
    };
  });

  return useCallback(
    (target: HTMLElement | null) => {
      element.value = target;
    },
    [element]
  );
}
