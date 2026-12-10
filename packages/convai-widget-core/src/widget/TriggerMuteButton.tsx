import { useCallback } from "preact/compat";
import { useAudioConfig } from "../contexts/audio-config";
import { Button, ButtonProps } from "../components/Button";
import { SizeTransition } from "../components/SizeTransition";
import { useTextContents } from "../contexts/text-contents";
import { useVoiceLevelVisible, VoiceLevel } from "./VoiceLevel";

type TriggerMuteButtonProps = Omit<ButtonProps, "icon"> & {
  // Mic level bars beside the button, as in a call's mic control
  showLevel?: boolean;
};

export function TriggerMuteButton({
  showLevel = false,
  ...props
}: TriggerMuteButtonProps) {
  const text = useTextContents();
  const { isMuted, isMutingEnabled, setIsMuted } = useAudioConfig();
  const isLevelVisible = useVoiceLevelVisible();

  const onClick = useCallback(() => {
    setIsMuted(!isMuted.peek());
  }, [setIsMuted]);

  if (!isMutingEnabled.value) {
    return null;
  }

  const button = (
    <Button
      aria-label={text.mute_microphone}
      aria-pressed={isMuted.value}
      icon={isMuted.value ? "mic-off" : "mic"}
      onClick={onClick}
      {...props}
    />
  );

  if (!showLevel) {
    return button;
  }

  return (
    <div className="flex items-center rounded-button bg-base-active pointer-events-auto">
      <SizeTransition visible={isLevelVisible.value}>
        <VoiceLevel className="px-3 text-accent" />
      </SizeTransition>
      {button}
    </div>
  );
}
