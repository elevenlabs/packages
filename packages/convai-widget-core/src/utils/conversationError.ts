import { useTextContents } from "../contexts/text-contents";
import type { TextContents } from "../types/config";

/** Failures the widget explains in its own words instead of the raw reason. */
export type ConversationErrorCode =
  | "microphone_blocked"
  | "microphone_not_found"
  | "microphone_unavailable";

export interface ConversationError {
  /** The raw reason, shown when the widget has no friendlier copy for it. */
  message: string;
  code?: ConversationErrorCode;
}

/** Maps the errors `getUserMedia` rejects with when a call starts. */
export function getConversationErrorCode(
  cause: unknown
): ConversationErrorCode | undefined {
  if (!(cause instanceof DOMException)) {
    return undefined;
  }
  switch (cause.name) {
    // Denied by the visitor, the browser, the OS or the embedding page
    case "NotAllowedError":
      return "microphone_blocked";
    case "NotFoundError":
      return "microphone_not_found";
    // Usually held by another app
    case "NotReadableError":
      return "microphone_unavailable";
    default:
      return undefined;
  }
}

const TEXT_KEYS: Record<
  ConversationErrorCode,
  { title: keyof TextContents; description: keyof TextContents }
> = {
  microphone_blocked: {
    title: "microphone_blocked_title",
    description: "microphone_blocked_description",
  },
  microphone_not_found: {
    title: "microphone_not_found_title",
    description: "microphone_not_found_description",
  },
  microphone_unavailable: {
    title: "microphone_unavailable_title",
    description: "microphone_unavailable_description",
  },
};

export function useConversationErrorText(error: ConversationError | null) {
  const text = useTextContents();
  const keys = error?.code ? TEXT_KEYS[error.code] : null;

  return {
    title: keys ? text[keys.title] : text.error_occurred,
    description: keys ? text[keys.description] : error?.message,
    // The failures explained here happen before a conversation exists, so the
    // last ID would belong to an earlier one.
    showConversationId: !keys,
  };
}
