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
  /** The server's own explanation, when it is worded for the visitor. */
  reason?: string;
}

// Sent with reasons worded for the visitor, such as a daily limit.
const VISITOR_REASON_CLOSE_CODE = 4300;

export function getStartError(cause: unknown): ConversationError {
  if (cause instanceof DOMException) {
    // The errors `getUserMedia` rejects with
    switch (cause.name) {
      // Denied by the visitor, the browser, the OS or the embedding page
      case "NotAllowedError":
        return { code: "microphone_blocked" };
      case "NotFoundError":
        return { code: "microphone_not_found" };
      // Usually held by another app
      case "NotReadableError":
        return { code: "microphone_unavailable" };
    }
  }
  if (
    cause instanceof SessionConnectionError &&
    cause.closeCode === VISITOR_REASON_CLOSE_CODE &&
    cause.closeReason
  ) {
    return { code: "start_failed", reason: cause.closeReason };
  }
  if (
    !navigator.onLine ||
    // The socket failed and the server gave no reason for it
    (cause instanceof SessionConnectionError && !cause.closeReason) ||
    // What LiveKit throws when it cannot reach its server
    (cause instanceof Error && cause.name === "ConnectionError")
  ) {
    return { code: "connection_failed" };
  }
  return { code: "start_failed" };
}

export function getDisconnectError(
  details: Extract<DisconnectionDetails, { reason: "error" }>
): ConversationError {
  // Without the `guardrail_triggered` client event, only the close reason
  // says so.
  if (details.message.includes("guardrail was triggered")) {
    return { code: "guardrail_triggered" };
  }
  if (details.context.type === "max_duration_exceeded") {
    return { code: "time_limit_reached" };
  }
  // Only the server gives a close reason; a dropped socket or WebRTC
  // connection has none.
  if (!details.closeReason) {
    return { code: "connection_lost" };
  }
  if (details.closeCode === VISITOR_REASON_CLOSE_CODE) {
    return { code: "conversation_failed", reason: details.closeReason };
  }
  return { code: "conversation_failed" };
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
    description: error?.reason ?? text[description],
    showConversationId:
      conversationId === "always" ||
      (conversationId === "if_enabled" && !!config.value.show_conversation_id),
  };
}
