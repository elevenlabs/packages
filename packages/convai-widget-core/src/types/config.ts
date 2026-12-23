import { Language } from "@elevenlabs/client";

export const Variants = ["tiny", "compact", "full"] as const;
export type Variant = (typeof Variants)[number];

export function parseVariant(variant: string | undefined): Variant {
  return Variants.includes(variant as Variant)
    ? (variant as Variant)
    : Variants[0];
}

export const Layouts = ["default", "page", "side-panel"] as const;
export type Layout = (typeof Layouts)[number];

export function parseLayout(layout: string | undefined): Layout {
  return Layouts.includes(layout as Layout) ? (layout as Layout) : Layouts[0];
}

export const DefaultSizes = ["compact", "expanded"] as const;
export type DefaultSize = (typeof DefaultSizes)[number];

export function parseDefaultSize(size: string | undefined): DefaultSize {
  return DefaultSizes.includes(size as DefaultSize)
    ? (size as DefaultSize)
    : DefaultSizes[0];
}

export const StartCollapsedOptions = ["never", "mobile", "always"] as const;
export type StartCollapsed = (typeof StartCollapsedOptions)[number];

export function parseStartCollapsed(value: string | undefined): StartCollapsed {
  return StartCollapsedOptions.includes(value as StartCollapsed)
    ? (value as StartCollapsed)
    : StartCollapsedOptions[0];
}

export const Placements = [
  "top-left",
  "top",
  "top-right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export type Placement = (typeof Placements)[number];
export function parsePlacement(placement: string | undefined): Placement {
  return Placements.includes(placement as Placement)
    ? (placement as Placement)
    : "bottom-right";
}

export type FeedbackMode = "none" | "during" | "end";
export type FeedbackType = "rating";
export type SyntaxHighlightTheme = "light" | "dark";

export type FirstMessageRichContent = {
  component: string;
  props: unknown;
};

export interface AllowlistItem {
  hostname: string;
}

export interface WidgetConfig {
  variant: Variant;
  placement: Placement;
  markdown_link_allowed_hosts?: AllowlistItem[];
  markdown_link_include_www?: boolean;
  markdown_link_allow_http?: boolean;
  avatar: AvatarConfig;
  feedback_mode: FeedbackMode;
  end_feedback?: {
    type: FeedbackType;
  } | null;
  language: Language;
  supported_language_overrides?: Language[];
  terms_html?: string | null;
  terms_text?: string | null;
  terms_key?: string;
  mic_muting_enabled: boolean;
  transcript_enabled: boolean;
  text_input_enabled: boolean;
  default_expanded: boolean;
  always_expanded: boolean;
  dismissible: boolean;
  start_collapsed?: StartCollapsed;
  strip_audio_tags?: boolean;
  text_contents: Partial<TextContents>;
  styles?: Partial<Styles>;
  language_presets: Partial<
    Record<
      Language,
      {
        text_contents?: Partial<TextContents>;
        first_message?: string;
        first_message_rich_content?: FirstMessageRichContent | null;
        terms_html?: string | null;
        terms_text?: string | null;
        terms_key?: string;
      }
    >
  >;
  disable_banner: boolean;
  override_link?: string;
  text_only: boolean;
  supports_text_only: boolean;
  first_message?: string;
  use_rtc?: boolean;
  syntax_highlight_theme?: SyntaxHighlightTheme;
  conversation_mode_toggle_enabled?: boolean;
  show_agent_status?: boolean;
  show_conversation_id?: boolean;
  dictation_enabled?: boolean;
  file_input_config?: {
    enabled?: boolean;
    max_files_per_conversation?: number;
  };
  show_resize_button?: boolean;
  mobile_fullscreen?: boolean;
  default_size?: DefaultSize;
  expand_on_carousel?: boolean;
  layout?: Layout;
  transcript_speech_sync_enabled?: boolean;
  end_confirmation_enabled?: boolean;
  show_language_selector_on_trigger?: boolean;
  first_message_rich_content?: FirstMessageRichContent | null;
  voice_resume?: boolean;
}

export type AvatarConfig =
  | {
      type: "orb";
      color_1: string;
      color_2: string;
    }
  | {
      type: "url";
      custom_url: string;
    }
  | {
      type: "image";
      url: string;
    };

export const DefaultTextContents = {
  main_label: "Need help?",
  start_call: "Start a call",
  start_chat: "Message",
  send_message: "Send",
  new_call: "New call",
  resume_call: "Resume call",
  end_call: "End",
  end_chat: "End chat",
  mute_microphone: "Mute microphone",
  text_mode: "Switch to text mode",
  voice_mode: "Switch to voice mode",
  voice_mode_label: "Voice",
  text_mode_label: "Text",
  switched_to_text_mode: "Switched to text mode",
  switched_to_voice_mode: "Switched to voice mode",
  change_language: "Change language",
  collapse: "Collapse",
  expand: "Expand",
  expand_widget: "Expand widget",
  collapse_widget: "Collapse widget",
  dismiss: "Dismiss",
  open_chat: "Open chat",
  copied: "Copied!",
  accept_terms: "Accept",
  dismiss_terms: "Cancel",
  end_chat_confirmation_title: "End this chat?",
  end_chat_confirmation_description:
    "You won't be able to send more messages in this conversation. You can start a new one at any time.",
  end_call_confirmation_title: "End this call?",
  end_call_confirmation_description:
    "The agent will stop listening. You can start a new call at any time.",
  end_call_confirm: "End call",
  cancel_end_confirmation: "Cancel",

  listening_status: "Listening",
  speaking_status: "Talk to interrupt",
  muted_status: "Mic muted",
  connecting_status: "Connecting",
  reconnecting_status: "Reconnecting...",
  chatting_status: "Chatting with AI Agent",
  queue_waiting_status:
    "All agents are busy right now. We'll connect you automatically as soon as one is available.",
  queue_waiting_status_short: "Waiting for an available agent",

  input_label: "Text message input",
  start_dictation: "Dictate a message",
  stop_dictation: "Stop dictating",
  dictation_unavailable: "Dictation isn't available right now",
  input_placeholder: "Send a message...",
  input_placeholder_text_only: "Send a message...",
  input_placeholder_new_conversation: "Start a new conversation",

  user_ended_conversation: "You ended the conversation",
  agent_ended_conversation: "The agent ended the conversation",
  conversation_id: "ID",
  error_occurred: "An error occurred",
  error_occurred_description: "Please try again in a moment.",
  microphone_blocked_title: "Microphone access is blocked",
  microphone_blocked_description:
    "Allow microphone access in your browser settings, then try again.",
  microphone_not_found_title: "No microphone found",
  microphone_not_found_description: "Connect a microphone, then try again.",
  microphone_unavailable_title: "Can't access your microphone",
  microphone_unavailable_description:
    "Make sure no other app is using it, then try again.",
  connection_failed_title: "Couldn't connect",
  connection_failed_description:
    "Check your internet connection, then try again.",
  connection_lost_title: "The connection was lost",
  connection_lost_description:
    "Check your internet connection, then try again.",
  time_limit_reached_title: "This conversation reached its time limit",
  time_limit_reached_description: "Start a new conversation to continue.",
  guardrail_triggered_title: "The agent can't help with this topic",
  guardrail_triggered_description: "Start a new conversation to continue.",
  queue_timed_out: "All agents are still busy. Please try again later.",
  copy_id: "Copy ID",
  initiate_feedback: "How was this conversation?",
  request_follow_up_feedback: "Tell us more",
  thanks_for_feedback: "Thank you for your feedback!",
  thanks_for_feedback_details:
    "Your feedback helps us improve our service and better support you in the future.",
  follow_up_feedback_placeholder: "Tell us more about your experience...",
  submit: "Submit",
  go_back: "Go back",
  copy: "Copy",
  download: "Download",
  wrap: "Wrap",
  agent_working: "Working...",
  agent_done: "Completed",
  agent_error: "Error occurred",
  attach_file: "Attach file",
  remove_file: "Remove file",
  file_upload_error: "Failed to upload file.",
  file_type_unsupported: "Unsupported file type. Accepted types:",
  file_too_large: "File size exceeds the maximum limit.",
  file_limit_reached: "Maximum number of files for this conversation reached.",
  typing_indicator: "Agent is typing ...",
  thinking_status: "Thinking...",
  rich_content_unavailable: "This content could not be displayed",
  carousel_previous: "Previous",
  carousel_next: "Next",
  new_message: "1 new message",
  new_messages: "{count} new messages",
};

export const TextKeys = Object.keys(
  DefaultTextContents
) as (keyof typeof DefaultTextContents)[];

export type TextContents = typeof DefaultTextContents;

export const DefaultStyles = {
  base: "#ffffff",
  base_hover: "#f9fafb",
  base_active: "#f3f4f6",
  base_border: "#e5e7eb",
  base_subtle: "#6b7280",
  base_primary: "#000000",
  base_error: "#ef4444",
  accent: "#000000",
  accent_hover: "#1f2937",
  accent_active: "#374151",
  accent_border: "#4b5563",
  accent_subtle: "#6b7280",
  accent_primary: "#ffffff",
  launcher_base: "var(--el-base)",
  launcher_base_hover: "var(--el-base-hover)",
  launcher_base_active: "var(--el-base-active)",
  launcher_base_border: "var(--el-base-border)",
  launcher_base_subtle: "var(--el-base-subtle)",
  launcher_base_primary: "var(--el-base-primary)",
  launcher_accent: "var(--el-accent)",
  launcher_accent_hover: "var(--el-accent-hover)",
  launcher_accent_active: "var(--el-accent-active)",
  launcher_accent_primary: "var(--el-accent-primary)",
  overlay_padding: 32,
  panel_width: "clamp(400px, 33vw, 560px)",
  button_radius: 18,
  input_radius: 10,
  bubble_radius: 15,
  sheet_radius: "calc(var(--el-button-radius) + 6px)",
  compact_sheet_radius: "calc(var(--el-button-radius) + 12px)",
  dropdown_sheet_radius: "calc(var(--el-input-radius) + 6px)",
};

export const StyleKeys = Object.keys(
  DefaultStyles
) as (keyof typeof DefaultStyles)[];

export type Styles = typeof DefaultStyles;

export function parseLocation(location: string = "us"): Location {
  switch (location) {
    case "eu-residency":
    case "in-residency":
    case "sg-residency":
    case "ca-residency":
    case "au-residency":
    case "us":
    case "global":
      return location;
    default:
      console.warn(
        `[ConversationalAI] Invalid server-location: ${location}. Defaulting to "us"`
      );
      return "us";
  }
}
export type Location =
  | "us"
  | "global"
  | "eu-residency"
  | "in-residency"
  | "sg-residency"
  | "ca-residency"
  | "au-residency";
