import {
  ReadonlySignal,
  useComputed,
  useSignal,
  useSignalEffect,
} from "@preact/signals";
import { TinyColor } from "@ctrl/tinycolor";
import { ComponentChildren } from "preact";
import { createContext } from "preact/compat";
import {
  DefaultStyles,
  parseDefaultSize,
  parseStartCollapsed,
  parseLayout,
  parsePlacement,
  parseVariant,
  type SyntaxHighlightTheme,
  type WidgetConfig,
} from "../types/config";
import { useAttribute } from "./attributes";
import { useOrchestrator } from "./orchestrator-config";
import { useServerLocation } from "./server-location";

import { useContextSafely } from "../utils/useContextSafely";
import { parseBoolAttribute } from "../types/attributes";
import { useLanguageConfig } from "./language-config";
import { useConversation } from "./conversation";
import {
  interpolateDynamicVariables,
  parseDynamicVariables,
} from "../utils/dynamicVariables";

const WidgetConfigContext = createContext<ReadonlySignal<WidgetConfig> | null>(
  null
);

// Self-hosted orchestrators have no HTTP API to serve a widget appearance config.
const DefaultOrchestratorWidgetConfig: WidgetConfig = {
  variant: "full",
  placement: "bottom-right",
  avatar: {
    type: "orb",
    color_1: "#2792dc",
    color_2: "#9ce6e6",
  },
  feedback_mode: "none",
  language: "en",
  mic_muting_enabled: false,
  transcript_enabled: true,
  text_input_enabled: true,
  default_expanded: false,
  always_expanded: false,
  dismissible: false,
  text_contents: {},
  language_presets: {},
  disable_banner: false,
  text_only: false,
  supports_text_only: true,
};

interface WidgetConfigProviderProps {
  children: ComponentChildren;
}

export function WidgetConfigProvider({ children }: WidgetConfigProviderProps) {
  const { serverUrl } = useServerLocation();
  const agentId = useAttribute("agent-id");
  const overrideConfig = useAttribute("override-config");
  const signedUrl = useAttribute("signed-url");
  const orchestrator = useOrchestrator();
  const fetchedConfig = useSignal<WidgetConfig | null>(null);

  useSignalEffect(() => {
    if (overrideConfig.value) {
      try {
        const config = JSON.parse(overrideConfig.value);
        if (config) {
          fetchedConfig.value = config;
          return;
        }
      } catch (error: any) {
        console.error(
          `[ConversationalAI] Cannot parse override-config: ${error?.message}`
        );
      }
    }
    if (orchestrator.enabled.value) {
      fetchedConfig.value = structuredClone(DefaultOrchestratorWidgetConfig);
      return;
    }
    let currentAgentId: string | undefined = agentId.value;
    let conversationSignature: string | undefined;
    if (signedUrl.value) {
      const params = new URL(signedUrl.value).searchParams;
      currentAgentId = params.get("agent_id") ?? agentId.value;
      conversationSignature = params.get("conversation_signature") ?? undefined;
    }

    if (!currentAgentId) {
      fetchedConfig.value = null;
      return;
    }

    const abort = new AbortController();
    fetchConfig(
      currentAgentId,
      serverUrl.value,
      abort.signal,
      conversationSignature
    )
      .then(config => {
        if (!abort.signal.aborted) {
          fetchedConfig.value = config;
        }
      })
      .catch(error => {
        console.error(
          `[ConversationalAI] Cannot fetch config for agent ${agentId.value}: ${error?.message}`
        );
        if (!abort.signal.aborted) {
          fetchedConfig.value = null;
        }
      });

    return () => {
      abort.abort();
    };
  });

  const variant = useAttribute("variant");
  const placement = useAttribute("placement");
  const termsKey = useAttribute("terms-key");
  const micMuting = useAttribute("mic-muting");
  const transcript = useAttribute("transcript");
  const textInput = useAttribute("text-input");
  const defaultExpanded = useAttribute("default-expanded");
  const alwaysExpanded = useAttribute("always-expanded");
  const dismissible = useAttribute("dismissible");
  const startCollapsed = useAttribute("start-collapsed");
  const stripAudioTags = useAttribute("strip-audio-tags");
  const overrideTextOnly = useAttribute("override-text-only");
  const useRtc = useAttribute("use-rtc");
  const showAgentStatus = useAttribute("show-agent-status");
  const showConversationId = useAttribute("show-conversation-id");
  const showResizeButton = useAttribute("show-resize-button");
  const mobileFullscreen = useAttribute("mobile-fullscreen");
  const defaultSize = useAttribute("default-size");
  const expandOnCarousel = useAttribute("expand-on-carousel");
  const layout = useAttribute("layout");
  const transcriptSpeechSync = useAttribute("transcript-speech-sync");
  const endConfirmation = useAttribute("end-confirmation");
  const showLanguageSelectorOnTrigger = useAttribute(
    "show-language-selector-on-trigger"
  );

  const value = useComputed<WidgetConfig | null>(() => {
    if (!fetchedConfig.value) {
      return null;
    }

    const patchedVariant = variant.value ?? fetchedConfig.value.variant;
    const patchedPlacement = placement.value ?? fetchedConfig.value.placement;
    const patchedTermsKey = termsKey.value ?? fetchedConfig.value.terms_key;

    const textOnly =
      parseBoolAttribute(overrideTextOnly.value) ??
      fetchedConfig.value.text_only ??
      false;

    const patchedMicMuting =
      parseBoolAttribute(micMuting.value) ??
      fetchedConfig.value.mic_muting_enabled;
    const patchedTranscript =
      parseBoolAttribute(transcript.value) ??
      fetchedConfig.value.transcript_enabled;
    const patchedTextInput =
      parseBoolAttribute(textInput.value) ??
      fetchedConfig.value.text_input_enabled;
    const patchedLayout = parseLayout(
      layout.value ?? fetchedConfig.value.layout
    );
    const isPage = patchedLayout === "page";
    const patchedAlwaysExpanded =
      parseBoolAttribute(alwaysExpanded.value) ??
      fetchedConfig.value.always_expanded ??
      false;
    const patchedDefaultExpanded =
      parseBoolAttribute(defaultExpanded.value) ??
      fetchedConfig.value.default_expanded ??
      false;
    const patchedDismissible =
      parseBoolAttribute(dismissible.value) ??
      fetchedConfig.value.dismissible ??
      false;
    const patchedStripAudioTags =
      parseBoolAttribute(stripAudioTags.value) ??
      fetchedConfig.value.strip_audio_tags ??
      !textOnly;
    const patchedUseRtc =
      parseBoolAttribute(useRtc.value) ?? fetchedConfig.value.use_rtc ?? false;
    const patchedShowAgentStatus =
      parseBoolAttribute(showAgentStatus.value) ??
      fetchedConfig.value.show_agent_status ??
      false;
    const patchedShowConversationId =
      parseBoolAttribute(showConversationId.value) ??
      fetchedConfig.value.show_conversation_id ??
      true;
    const patchedShowResizeButton =
      parseBoolAttribute(showResizeButton.value) ??
      fetchedConfig.value.show_resize_button ??
      true;
    const patchedMobileFullscreen =
      parseBoolAttribute(mobileFullscreen.value) ??
      fetchedConfig.value.mobile_fullscreen ??
      true;
    const patchedExpandOnCarousel =
      parseBoolAttribute(expandOnCarousel.value) ??
      fetchedConfig.value.expand_on_carousel ??
      false;
    const patchedTranscriptSpeechSync =
      parseBoolAttribute(transcriptSpeechSync.value) ??
      fetchedConfig.value.transcript_speech_sync_enabled ??
      true;
    const patchedEndConfirmation =
      parseBoolAttribute(endConfirmation.value) ??
      fetchedConfig.value.end_confirmation_enabled ??
      false;
    const patchedShowLanguageSelectorOnTrigger =
      parseBoolAttribute(showLanguageSelectorOnTrigger.value) ??
      fetchedConfig.value.show_language_selector_on_trigger ??
      true;

    return {
      ...fetchedConfig.value,
      variant: parseVariant(patchedVariant),
      placement: parsePlacement(patchedPlacement),
      terms_key: patchedTermsKey,
      mic_muting_enabled: !textOnly && patchedMicMuting,
      // A page always shows the chat
      transcript_enabled: textOnly || isPage || patchedTranscript,
      text_input_enabled: textOnly || isPage || patchedTextInput,
      // A page has nothing to collapse into or dismiss to
      always_expanded: isPage || patchedAlwaysExpanded,
      default_expanded: patchedDefaultExpanded,
      dismissible: !isPage && patchedDismissible,
      start_collapsed: isPage
        ? "never"
        : parseStartCollapsed(
            startCollapsed.value ?? fetchedConfig.value.start_collapsed
          ),
      strip_audio_tags: patchedStripAudioTags,
      use_rtc: patchedUseRtc,
      show_agent_status: patchedShowAgentStatus,
      show_conversation_id: patchedShowConversationId,
      show_resize_button: !isPage && patchedShowResizeButton,
      mobile_fullscreen: patchedMobileFullscreen,
      default_size: parseDefaultSize(
        defaultSize.value ?? fetchedConfig.value.default_size
      ),
      expand_on_carousel: patchedExpandOnCarousel,
      layout: patchedLayout,
      transcript_speech_sync_enabled: patchedTranscriptSpeechSync,
      end_confirmation_enabled: patchedEndConfirmation,
      show_language_selector_on_trigger: patchedShowLanguageSelectorOnTrigger,
    };
  });

  if (!value.value) {
    return null;
  }

  return (
    <WidgetConfigContext.Provider value={value as ReadonlySignal<WidgetConfig>}>
      {children}
    </WidgetConfigContext.Provider>
  );
}

export function useWidgetConfig() {
  return useContextSafely(WidgetConfigContext);
}

export function useTextOnly() {
  const override = useAttribute("override-text-only");
  const config = useWidgetConfig();

  return useComputed(
    () => parseBoolAttribute(override.value) ?? config.value.text_only ?? false
  );
}

// Voice-capable agents write first_message for TTS, so its text copy drops the
// audio tags the way voice bubbles do. Text-only widgets keep them.
export function useStripFirstMessageAudioTags() {
  const textOnly = useTextOnly();
  const config = useWidgetConfig();

  return useComputed(() => !textOnly.value && !!config.value.strip_audio_tags);
}

export function useIsConversationTextOnly() {
  const textOnly = useTextOnly();
  const { conversationTextOnly } = useConversation();

  return useComputed(() => conversationTextOnly.value ?? textOnly.value);
}

export function useFirstMessage() {
  const override = useAttribute("override-first-message");
  const config = useWidgetConfig();
  const { language } = useLanguageConfig();
  const dynamicVariablesJSON = useAttribute("dynamic-variables");
  return useComputed(() => {
    const firstMessage =
      override.value ??
      config.value.language_presets?.[language.value.languageCode]
        ?.first_message ??
      config.value.first_message ??
      null;
    if (firstMessage == null) {
      return null;
    }
    return interpolateDynamicVariables(
      firstMessage,
      parseDynamicVariables(dynamicVariablesJSON.value)
    );
  });
}

export function useFirstMessageRichContent() {
  const config = useWidgetConfig();
  const { language } = useLanguageConfig();
  return useComputed(
    () =>
      config.value.language_presets?.[language.value.languageCode]
        ?.first_message_rich_content ??
      config.value.first_message_rich_content ??
      null
  );
}

export function useTextInputEnabled() {
  const config = useWidgetConfig();
  return useComputed(() => config.value.text_input_enabled ?? false);
}

export function useTriggerEntryPoints() {
  const textOnly = useTextOnly();
  return {
    showCall: useComputed(() => !textOnly.value),
    showMessage: useTextInputEnabled(),
  };
}

export function useFileInputEnabled() {
  const config = useWidgetConfig();
  const orchestrator = useOrchestrator();
  // File uploads post to the ElevenLabs cloud API, which orchestrator sessions must never call.
  return useComputed(
    () =>
      !orchestrator.enabled.value &&
      (config.value.file_input_config?.enabled ?? false)
  );
}

export function useDictationEnabled() {
  const config = useWidgetConfig();
  const orchestrator = useOrchestrator();
  // Dictation tokens come from the ElevenLabs cloud API, which orchestrator sessions must never call.
  return useComputed(
    () =>
      !orchestrator.enabled.value &&
      !!config.value.text_input_enabled &&
      !!config.value.dictation_enabled
  );
}

export function useFileInputMaxFiles() {
  const config = useWidgetConfig();
  return useComputed(
    () => config.value.file_input_config?.max_files_per_conversation ?? null
  );
}

export function useLocalizedTerms() {
  const config = useWidgetConfig();
  const { language } = useLanguageConfig();

  return useComputed(() => {
    if (config.value.terms_html == null && config.value.terms_text == null) {
      return {
        terms_html: undefined,
        terms_text: undefined,
        terms_key: undefined,
      };
    }

    const languagePreset =
      config.value.language_presets?.[language.value.languageCode];

    return {
      terms_html: languagePreset?.terms_html ?? config.value.terms_html,
      terms_text: languagePreset?.terms_text ?? config.value.terms_text,
      terms_key: languagePreset?.terms_key ?? config.value.terms_key,
    };
  });
}

export function useWebRTC() {
  const config = useWidgetConfig();
  return useComputed(() => config.value.use_rtc ?? false);
}

export function useEndFeedbackType() {
  const config = useWidgetConfig();
  const orchestrator = useOrchestrator();
  // End-of-call feedback posts to the ElevenLabs cloud API, which orchestrator sessions must never call.
  return useComputed(() =>
    orchestrator.enabled.value
      ? null
      : (config.value.end_feedback?.type ?? null)
  );
}

export interface MarkdownLinkConfig {
  allowedHosts: string[];
  includeWww: boolean;
  allowHttp: boolean;
}

export function useMarkdownLinkConfig() {
  const overrideHosts = useAttribute("markdown-link-allowed-hosts");
  const overrideIncludeWww = useAttribute("markdown-link-include-www");
  const overrideAllowHttp = useAttribute("markdown-link-allow-http");
  const config = useWidgetConfig();

  return useComputed<MarkdownLinkConfig>(() => {
    let allowedHosts: string[] = [];

    if (overrideHosts.value) {
      allowedHosts = overrideHosts.value
        .split(",")
        .map(d => d.trim())
        .filter(Boolean);
    } else {
      const hosts = config.value.markdown_link_allowed_hosts;
      if (hosts && hosts.length > 0) {
        const hasWildcard = hosts.some(h => h.hostname === "*");
        if (hasWildcard) {
          allowedHosts = ["*"];
        } else {
          allowedHosts = hosts.map(h => h.hostname);
        }
      }
    }

    const includeWww =
      parseBoolAttribute(overrideIncludeWww.value) ??
      config.value.markdown_link_include_www ??
      true;

    const allowHttp =
      parseBoolAttribute(overrideAllowHttp.value) ??
      config.value.markdown_link_allow_http ??
      true;

    return { allowedHosts, includeWww, allowHttp };
  });
}

export function useSyntaxTheme() {
  const override = useAttribute("syntax-highlight-theme");
  const config = useWidgetConfig();

  return useComputed<SyntaxHighlightTheme>(() => {
    // Explicit override takes priority
    const explicitValue = override.value ?? config.value.syntax_highlight_theme;
    if (explicitValue === "light" || explicitValue === "dark") {
      return explicitValue;
    }
    // Auto-detect based on base_active background color
    const baseActive =
      config.value.styles?.base_active ?? DefaultStyles.base_active;
    const color = new TinyColor(baseActive);

    if (!color.isValid) {
      return "light";
    }
    return color.isDark() ? "dark" : "light";
  });
}

export function useAllowEvents() {
  const allowEvents = useAttribute("allow-events");
  return useComputed(() => {
    return parseBoolAttribute(allowEvents.value) ?? false;
  });
}

async function fetchConfig(
  agentId: string,
  serverUrl: string,
  signal: AbortSignal,
  conversationSignature?: string
): Promise<WidgetConfig> {
  const response = await fetch(
    `${serverUrl}/v1/convai/agents/${agentId}/widget${conversationSignature ? `?conversation_signature=${encodeURIComponent(conversationSignature)}` : ""}`,
    {
      signal,
    }
  );
  const data = await response.json();
  if (!data.widget_config) {
    throw new Error("Response does not contain widget_config");
  }
  return data.widget_config;
}
