import { signal, type ReadonlySignal } from "@preact/signals";
import {
  SessionConnectionError,
  stripAudioTags,
  type Callbacks,
  type DisconnectionDetails,
  type SessionConfig,
} from "@elevenlabs/client";
import type { TranscriptEntry } from "../contexts/conversation";
import { agentIdOf } from "./agentId";

const STORAGE_KEY_PREFIX = "elevenlabs_convai_persistent_session_";

// Sent by the orchestrator for an expired or unknown resume token, or a
// workspace without persistent sessions.
export const PERSISTENT_SESSION_REFUSED_CLOSE_CODE = 3000;

export function isPersistentSessionRefused(error: unknown): boolean {
  return (
    error instanceof SessionConnectionError &&
    error.closeCode === PERSISTENT_SESSION_REFUSED_CLOSE_CODE
  );
}

export function isFinalDisconnect(details: DisconnectionDetails): boolean {
  return (
    (details.reason === "agent" && details.context?.type === "end_call") ||
    (details.reason === "error" &&
      details.closeCode === PERSISTENT_SESSION_REFUSED_CLOSE_CODE)
  );
}

type ConversationHistory = Parameters<
  NonNullable<Callbacks["onConversationHistory"]>
>[0];

export function historyToTranscript(
  rows: ConversationHistory["rows"],
  conversationIndex: number,
  stripGreetingAudioTags: boolean,
  // A resumed voice call's turns render as spoken ones.
  isText = true
): TranscriptEntry[] {
  return rows.map(({ index, role, text, rich_content }) =>
    rich_content
      ? {
          type: "rich_content",
          component: rich_content.component,
          props: rich_content.props,
          richContentId: rich_content.rich_content_id,
          // No turn speaks under 0, so the card is never held back.
          eventId: 0,
          conversationIndex,
        }
      : {
          type: "message",
          role,
          // Row 0 is the greeting; a truncated history starts at a later row.
          message:
            stripGreetingAudioTags && index === 0 && role === "agent"
              ? stripAudioTags(text)
              : text,
          isText,
          conversationIndex,
        }
  );
}

export function configurePersistentSession(
  config: SessionConfig,
  {
    resume,
    resumeOnly,
    voiceResume,
    unavailable,
  }: {
    resume: string | null;
    resumeOnly: boolean;
    voiceResume: boolean;
    unavailable: boolean;
  }
) {
  if (resume) {
    config.persistentSession = { token: resume, resumeOnly };
  } else if (resumeOnly) {
    // xi refuses a voice call's session unless the agent allows it, so a call
    // without it connects as a new conversation straight away.
    if (voiceResume) {
      config.persistentSession = { resumeOnly };
    } else {
      delete config.persistentSession;
    }
  }
  if (unavailable) {
    delete config.persistentSession;
  } else if (config.persistentSession && config.agentId) {
    // Persistent sessions are websocket only; an agent with use_rtc would
    // otherwise route this conversation over WebRTC.
    config.connectionType = "websocket";
  }
}

function storageKey(config: SessionConfig): string | null {
  if (!config.persistentSession) return null;
  const agentId = agentIdOf(config);
  if (!agentId) return null;
  // A configured user id keeps one visitor's chat from resuming for the
  // next visitor on a shared browser.
  const userSuffix = config.userId ? `_${config.userId}` : "";
  return STORAGE_KEY_PREFIX + agentId + userSuffix;
}

export function createStoredSession(config: ReadonlySignal<SessionConfig>) {
  const read = (): string | null => {
    try {
      const key = storageKey(config.peek());
      return key ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  };
  // Mirrors the stored token so the UI can react to it; localStorage is not
  // reactive on its own.
  const hasStoredSession = signal(!!read());

  return {
    hasStoredSession,
    read,
    store(token: string) {
      try {
        const key = storageKey(config.peek());
        if (key) localStorage.setItem(key, token);
      } catch (error) {
        console.warn(
          "[ConversationalAI] Could not store the persistent session:",
          error
        );
      }
      hasStoredSession.value = true;
    },
    clear() {
      try {
        const key = storageKey(config.peek());
        if (key) localStorage.removeItem(key);
      } catch {
        // Nothing to clear when storage is unavailable.
      }
      hasStoredSession.value = false;
    },
  };
}
