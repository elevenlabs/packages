import { Signal } from "@preact/signals";
import { useCallback, useEffect, useLayoutEffect, useRef } from "preact/compat";

const SCROLL_PIN_PADDING = 16;
const GESTURE_WINDOW_MS = 300;

export function useStickToBottom({
  scrollPinned,
}: {
  scrollPinned: Signal<boolean>;
}) {
  const scrollContainer = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  const scrollToBottom = useCallback(() => {
    const container = scrollContainer.current;
    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, []);

  const jumpToLatest = useCallback(() => {
    scrollPinned.value = true;
    scrollToBottom();
  }, [scrollPinned, scrollToBottom]);

  // Gestures only mark intent; unpin once the transcript actually moves up
  const lastUpwardGesture = useRef(0);
  const lastScrollTop = useRef(0);

  const handleWheel = useCallback((e: WheelEvent) => {
    if (e.deltaY < 0) {
      lastUpwardGesture.current = performance.now();
    }
  }, []);

  const lastTouchY = useRef<number | null>(null);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    if (touch) {
      lastTouchY.current = touch.clientY;
    }
  }, []);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    if (touch && lastTouchY.current !== null) {
      // If moving finger down, user is scrolling up (away from bottom)
      if (touch.clientY > lastTouchY.current) {
        lastUpwardGesture.current = performance.now();
      }
      lastTouchY.current = touch.clientY;
    }
  }, []);

  const handleScroll = useCallback(() => {
    const container = scrollContainer.current;
    if (!container) return;

    const { scrollTop, scrollHeight, clientHeight } = container;
    const isAtBottom =
      scrollHeight - scrollTop - clientHeight <= SCROLL_PIN_PADDING;
    const movedUp = scrollTop < lastScrollTop.current;
    lastScrollTop.current = scrollTop;

    if (isAtBottom) {
      scrollPinned.value = true;
    } else if (
      movedUp &&
      performance.now() - lastUpwardGesture.current < GESTURE_WINDOW_MS
    ) {
      scrollPinned.value = false;
    }
  }, [scrollPinned]);

  useEffect(() => {
    const container = scrollContainer.current;
    if (!container) return;

    // Passive so the browser never waits on these handlers before scrolling
    const options = { passive: true };
    container.addEventListener("wheel", handleWheel, options);
    container.addEventListener("touchstart", handleTouchStart, options);
    container.addEventListener("touchmove", handleTouchMove, options);
    return () => {
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
    };
  }, [handleWheel, handleTouchStart, handleTouchMove]);

  useLayoutEffect(() => {
    firstRender.current = false;

    const content = contentRef.current;
    const container = scrollContainer.current;
    if (!content || !container) return;

    // A transcript that mounts full, like a call resumed after a reload
    if (scrollPinned.peek()) {
      container.scrollTop = container.scrollHeight;
    }

    // Track initial height to detect first message vs initial render
    let lastHeight = content.getBoundingClientRect().height;

    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        if (entry.target === container) {
          // Otherwise the keyboard shortening it hides the latest messages
          if (scrollPinned.peek()) {
            container.scrollTop = container.scrollHeight;
          }
          continue;
        }

        const newHeight = entry.contentRect.height;
        const heightGrew = newHeight > lastHeight;
        lastHeight = newHeight;

        // Only scroll if content actually grew and we're pinned
        if (heightGrew && scrollPinned.peek()) {
          scrollToBottom();
        }
      }
    });

    resizeObserver.observe(content);
    resizeObserver.observe(container);
    return () => resizeObserver.disconnect();
  }, [scrollPinned, scrollToBottom]);

  return {
    scrollContainer,
    contentRef,
    handleScroll,
    firstRender,
    jumpToLatest,
  };
}
