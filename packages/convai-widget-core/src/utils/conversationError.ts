import {
  SessionConnectionError,
  type DisconnectionDetails,
} from "@elevenlabs/client";
import { useTextContents } from "../contexts/text-contents";
import { useWidgetConfig } from "../contexts/widget-config";
import type { TextContents } from "../types/config";

export type ConversationErrorCode =
  | "microphone_blocked"
  | "microphone_not_found"
  | "microphone_unavailable"
  | "connection_failed"
  | "start_failed"
  | "connection_lost"
  | "time_limit_reached"
  | "guardrail_triggered"
  | "conversation_failed";

export interface ConversationError {
  code: ConversationErrorCode;
}

/** Why a conversation could not start, from what `startSession` threw. */
export function getStartErrorCode(cause: unknown): ConversationErrorCode {
  if (cause instanceof DOMException) {
    // The errors `getUserMedia` rejects with
    switch (cause.name) {
      // Denied by the visitor, the browser, the OS or the embedding page
      case "NotAllowedError":
        return "microphone_blocked";
      case "NotFoundError":
        return "microphone_not_found";
      // Usually held by another app
      case "NotReadableError":
        return "microphone_unavailable";
    }
  }
  if (
    !navigator.onLine ||
    // The socket failed and the server gave no reason for it
    (cause instanceof SessionConnectionError && !cause.closeReason) ||
    // What LiveKit throws when it cannot reach its server
    (cause instanceof Error && cause.name === "ConnectionError")
  ) {
    return "connection_failed";
  }
  return "start_failed";
}

/** Why a conversation that was under way got cut off. */
export function getDisconnectErrorCode(
  details: Extract<DisconnectionDetails, { reason: "error" }>
): ConversationErrorCode {
  // Agents without the `guardrail_triggered` client event only say so in the
  // close reason, e.g. "Conversation was stopped because the 'Prompt
  // Injection' guardrail was triggered".
  if (details.message.includes("guardrail was triggered")) {
    return "guardrail_triggered";
  }
  if (details.context.type === "max_duration_exceeded") {
    return "time_limit_reached";
  }
  // Only the server gives a close reason; a dropped socket or WebRTC
  // connection has none.
  if (!details.closeReason) {
    return "connection_lost";
  }
  return "conversation_failed";
}

const PRESENTATION: Record<
  ConversationErrorCode,
  {
    title: keyof TextContents;
    description: keyof TextContents;
    // "never" where no conversation started, so the last ID would belong to an
    // earlier one. "if_enabled" for endings, which follow the same setting as
    // the others. "always" for failures a visitor may need to report.
    conversationId: "never" | "if_enabled" | "always";
  }
> = {
  microphone_blocked: {
    title: "microphone_blocked_title",
    description: "microphone_blocked_description",
    conversationId: "never",
  },
  microphone_not_found: {
    title: "microphone_not_found_title",
    description: "microphone_not_found_description",
    conversationId: "never",
  },
  microphone_unavailable: {
    title: "microphone_unavailable_title",
    description: "microphone_unavailable_description",
    conversationId: "never",
  },
  connection_failed: {
    title: "connection_failed_title",
    description: "connection_failed_description",
    conversationId: "never",
  },
  start_failed: {
    title: "error_occurred",
    description: "error_occurred_description",
    conversationId: "never",
  },
  connection_lost: {
    title: "connection_lost_title",
    description: "connection_lost_description",
    conversationId: "always",
  },
  time_limit_reached: {
    title: "time_limit_reached_title",
    description: "time_limit_reached_description",
    conversationId: "if_enabled",
  },
  guardrail_triggered: {
    title: "guardrail_triggered_title",
    description: "guardrail_triggered_description",
    conversationId: "if_enabled",
  },
  conversation_failed: {
    title: "error_occurred",
    description: "error_occurred_description",
    conversationId: "always",
  },
};

export function useConversationErrorText(error: ConversationError | null) {
  const text = useTextContents();
  const config = useWidgetConfig();
  const { title, description, conversationId } =
    PRESENTATION[error?.code ?? "conversation_failed"];

  return {
    title: text[title],
    description: text[description],
    showConversationId:
      conversationId === "always" ||
      (conversationId === "if_enabled" && !!config.value.show_conversation_id),
  };
}
