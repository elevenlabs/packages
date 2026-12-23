import { Button } from "../components/Button";
import { useTextContents } from "../contexts/text-contents";
import { cn } from "../utils/cn";
import type { Dictation } from "./useDictation";

export function DictationButton({ dictation }: { dictation: Dictation }) {
  const text = useTextContents();
  const active = dictation.isActive.value;
  const starting = dictation.isStarting.value;
  return (
    <Button
      icon={starting ? "loader" : active ? "stop" : "mic"}
      iconClassName={cn(
        starting && "animate-spin",
        active && "scale-75 [&_svg]:fill-current"
      )}
      variant={active ? "primary" : "secondary"}
      aria-label={active ? text.stop_dictation : text.start_dictation}
      aria-pressed={active}
      // Keeps focus in the textarea where the words land
      onMouseDown={e => e.preventDefault()}
      onClick={active ? dictation.stop : dictation.start}
      className={cn(
        "pointer-events-auto",
        !active &&
          "bg-base text-base-primary hover:bg-base-hover active:bg-base-active"
      )}
    />
  );
}
