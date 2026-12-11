export function parseBoolAttribute(value: string | undefined): boolean | null {
  if (!value) {
    return null;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }

  return null;
}

export const CustomAttributeList = [
  "variant",
  "placement",
  "override-config",
  "avatar-image-url",
  "avatar-orb-color-1",
  "avatar-orb-color-2",
  "agent-id",
  "signed-url",
  "orchestrator-url",
  "orchestrator-agent-config",
  "terms-key",
  "server-location",
  "language",
  "dynamic-variables",
  "show-avatar-when-collapsed",
  "override-prompt",
  "override-llm",
  "override-speed",
  "override-stability",
  "override-similarity-boost",
  "override-clone-strength",
  "override-gain-db",
  "override-first-message",
  "override-language",
  "override-voice-id",
  "override-text-only",
  "mic-muting",
  "transcript",
  "text-input",
  "text-contents",
  "default-expanded",
  "always-expanded",
  "dismissible",
  "start-collapsed",
  "strip-audio-tags",
  "user-id",
  "use-rtc",
  "collect-feedback",
  "worklet-path-raw-audio-processor",
  "worklet-path-audio-concat-processor",
  "worklet-path-libsamplerate",
  "syntax-highlight-theme",
  "markdown-link-allowed-hosts",
  "markdown-link-include-www",
  "markdown-link-allow-http",
  "allow-events",
  "show-agent-status",
  "show-conversation-id",
  "show-resize-button",
  "mobile-fullscreen",
  "default-size",
  "expand-on-carousel",
  "layout",
  "transcript-speech-sync",
  "end-confirmation",
  "show-language-selector-on-trigger",
  "environment",
  "persistent-session",
] as const;

export type CustomAttributes = {
  [key in (typeof CustomAttributeList)[number]]?: string;
};
