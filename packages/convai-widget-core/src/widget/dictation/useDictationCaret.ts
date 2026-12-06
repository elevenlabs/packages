import { ReadonlySignal, useSignalEffect } from "@preact/signals";
import { RefObject, useEffect, useRef } from "preact/compat";
import { useReducedMotion } from "../../utils/useReducedMotion";
import { DictationCaretRenderer } from "./caretRenderer";
import { measureCaret } from "./measureCaret";

/** While `active`, replaces the textarea's caret with the dictation caret at the end of the text. */
export function useDictationCaret(
  ref: RefObject<HTMLTextAreaElement>,
  active: boolean,
  text: ReadonlySignal<string>
) {
  const reducedMotion = useReducedMotion();
  const trackRef = useRef<((animate: boolean) => void) | null>(null);

  useEffect(() => {
    const el = ref.current;
    const container = el?.parentElement;
    if (!active || !el || !container) return;

    const themeTextColor = getComputedStyle(el).color;
    const renderer = new DictationCaretRenderer(container, themeTextColor);
    let raf = 0;
    let pendingAnimate = false;
    const measure = () => {
      raf = 0;
      if (pendingAnimate) el.scrollTop = el.scrollHeight;
      const caret = measureCaret(el, el.value.length);
      const elRect = el.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      renderer.setTarget(
        elRect.left - containerRect.left - container.clientLeft + caret.x,
        elRect.top - containerRect.top - container.clientTop + caret.y,
        caret.h,
        pendingAnimate && !reducedMotion.peek()
      );
      pendingAnimate = false;
    };
    // Measures after the textarea has laid out the new text
    const track = (animate: boolean) => {
      pendingAnimate ||= animate;
      raf ||= requestAnimationFrame(measure);
    };
    const reposition = () => track(false);

    trackRef.current = track;
    el.style.caretColor = "transparent";
    track(false);
    el.addEventListener("scroll", reposition);
    window.addEventListener("resize", reposition);

    return () => {
      trackRef.current = null;
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", reposition);
      window.removeEventListener("resize", reposition);
      el.style.caretColor = "";
      renderer.destroy();
    };
  }, [active, ref, reducedMotion]);

  useSignalEffect(() => {
    text.value;
    trackRef.current?.(true);
  });
}
