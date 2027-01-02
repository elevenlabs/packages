import { useComputed, useSignalEffect } from "@preact/signals";
import { useRef } from "preact/compat";
import { clsx } from "clsx";
import { useAudioConfig } from "../contexts/audio-config";
import { useConversation } from "../contexts/conversation";
import { useConversationMode } from "../contexts/conversation-mode";
import { useIsConversationTextOnly } from "../contexts/widget-config";
import { useReducedMotion } from "../utils/useReducedMotion";

const BAR_WEIGHTS = [0.65, 1, 0.65];
const NOISE_FLOOR = 0.01;
// Speech averages ~0.05-0.2 across all frequency bins, so it fills the bars
const FULL_VOLUME = 0.15;
// Near-dots at rest, the middle a touch taller
function restScale(weight: number) {
  return 0.2 + 0.1 * weight;
}

function scaleY(scale: number) {
  return `scaleY(${scale.toFixed(3)})`;
}

function toLevel(volume: number) {
  return Math.min(
    1,
    Math.sqrt(Math.max(0, volume - NOISE_FLOOR) / FULL_VOLUME)
  );
}

export function useVoiceLevelVisible() {
  const { status, isWaitingForAgent } = useConversation();
  const { isMuted } = useAudioConfig();
  const { isTextMode } = useConversationMode();
  const textOnly = useIsConversationTextOnly();
  return useComputed(
    () =>
      status.value === "connected" &&
      !isWaitingForAgent.value &&
      !textOnly.value &&
      !isTextMode.value &&
      !isMuted.value
  );
}

export function VoiceLevel({ className }: { className?: string }) {
  const { getInputVolume } = useConversation();
  const isVisible = useVoiceLevelVisible();
  const reducedMotion = useReducedMotion();
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const isAnimated = useComputed(() => isVisible.value && !reducedMotion.value);

  useSignalEffect(() => {
    if (!isAnimated.value) return;

    const levels = BAR_WEIGHTS.map(() => 0);
    let id: number;
    function draw(time: number) {
      const level = toLevel(getInputVolume());
      BAR_WEIGHTS.forEach((weight, i) => {
        const wobble = 0.6 + 0.4 * Math.sin(time / (70 + i * 29) + i * 2);
        const target = level * weight * wobble;
        // Rise fast and fall a little slower, so syllables read as movement
        levels[i] += (target - levels[i]) * (target > levels[i] ? 0.6 : 0.3);
        const bar = barRefs.current[i];
        if (bar) {
          const rest = restScale(weight);
          bar.style.transform = scaleY(rest + (1 - rest) * levels[i]);
        }
      });
      id = requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(id);
      barRefs.current.forEach((bar, i) => {
        if (bar) bar.style.transform = scaleY(restScale(BAR_WEIGHTS[i]));
      });
    };
  });

  return (
    <div
      aria-hidden={true}
      data-voice-level
      className={clsx("flex items-center gap-[2px] h-3.5 shrink-0", className)}
    >
      {BAR_WEIGHTS.map((weight, i) => (
        <span
          key={i}
          ref={el => {
            barRefs.current[i] = el;
          }}
          style={{ transform: scaleY(restScale(weight)) }}
          className="w-[3px] h-3.5 rounded-full bg-current"
        />
      ))}
    </div>
  );
}
