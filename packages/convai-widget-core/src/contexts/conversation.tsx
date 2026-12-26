import {
  Conversation,
  MessageAttachment,
  Mode,
  Role,
  SendUserMessageOptions,
  SessionConfig,
  Status,
} from "@elevenlabs/client";
import {
  computed,
  signal,
  useComputed,
  useSignalEffect,
} from "@preact/signals";
import { ComponentChildren } from "preact";
import { createContext, useCallback, useMemo } from "preact/compat";
import { useEffect, useRef } from "react";
import { useSessionConfig } from "./session-config";
import FingerprintJS from "@fingerprintjs/fingerprintjs";

import { useContextSafely } from "../utils/useContextSafely";
import { useTerms } from "./terms";
import {
  useFirstMessage,
  useFirstMessageRichContent,
  useStripFirstMessageAudioTags,
  useWidgetConfig,
} from "./widget-config";
import type { FirstMessageRichContent } from "../types/config";
import { ConversationMode } from "./conversation-mode";
import { useShadowHost } from "./shadow-host";
import {
  configurePersistentSession,
  createStoredSession,
  historyToTranscript,
  isFinalDisconnect,
  isPersistentSessionRefused,
} from "../utils/persistentSession";
import {
  buildResumeContext,
  createNavigationResumeStore,
  isFirstMessageOverrideRefused,
  navigationResumeExpiresAt,
  toTranscriptEntries,
  type NavigationResumeRecord,
} from "../utils/navigationResume";
import { SpeechReveal } from "../utils/speechReveal";
import { AgentThinking } from "../utils/agentThinking";
import {
  getDisconnectError,
  getStartError,
  type ConversationError,
  type ConversationErrorCode,
} from "../utils/conversationError";

const FIRST_MESSAGE_EVENT_ID = 1;

type AgentResponseState = Map<string, { index: number; isStreaming: boolean }>;

// Compatibility path for orchestrators released before response_id support.
type LegacyAgentStream = {
  index: number;
  eventId: number;
};

type LegacyAgentResponseState = {
  pending: LegacyAgentStream[];
  active: LegacyAgentStream | { eventId: number } | null;
  unmatchedResponse: {
    index: number;
    eventId: number;
    message: string;
  } | null;
  ignoredResponse: { eventId: number; message: string } | null;
};

type ConversationSetup = ReturnType<typeof useConversationSetup>;

interface ConversationProviderProps {
  children: ComponentChildren;
}

/** File metadata stored alongside a user message in the local transcript. */
export type TranscriptFileInput = {
  fileName: string;
  mimeType: string;
  previewUrl: string | null;
};

export type TranscriptEntry =
  | {
      type: "message";
      role: Role;
      message: string;
      isText: boolean;
      conversationIndex: number;
      eventId?: number;
      responseId?: string;
      fileInput?: TranscriptFileInput | null;
      attachments?: MessageAttachment[];
      visibleLength?: number;
      speechInterrupted?: boolean;
    }
  | {
      type: "agent_tool_request";
      toolName: string;
      toolType: string;
      toolCallId: string;
      eventId: number;
      conversationIndex: number;
    }
  | {
      type: "agent_tool_response";
      toolCallId: string;
      eventId: number;
      isError: boolean;
      conversationIndex: number;
    }
  | {
      type: "rich_content";
      component: string;
      props: unknown;
      conversationIndex: number;
      eventId: number;
      richContentId: string;
    }
  | {
      type: "disconnection";
      role: Role;
      message?: undefined;
      conversationIndex: number;
    }
  | {
      type: "error";
      code: ConversationErrorCode;
      reason?: string;
      conversationIndex: number;
    }
  | {
      type: "mode_toggle";
      mode: ConversationMode;
      conversationIndex: number;
    }
  | {
      type: "queue_timeout";
      conversationIndex: number;
    }
  | {
      type: "resume_prompt";
      conversationIndex: number;
    };

export const ConversationContext = createContext<ConversationSetup | null>(
  null
);

// TODO: drop once the backend stops stripping `*` and `##+` out of
// `agent_response` but not `agent_chat_response_part`.
function stripSpokenMarkdown(text: string): string {
  return text.replace(/\*+/g, "").replace(/#{2,}/g, "");
}

function isSameAgentText(streamed: string, final: string): boolean {
  return stripSpokenMarkdown(streamed) === stripSpokenMarkdown(final);
}

function finalizeAgentResponse(
  transcript: TranscriptEntry[],
  state: AgentResponseState,
  responseId: string,
  message: string,
  eventId: number,
  isText: boolean,
  conversationIndex: number,
  attachments?: MessageAttachment[]
): TranscriptEntry[] {
  const tracked = state.get(responseId);
  if (tracked) {
    const existingEntry = transcript[tracked.index];
    if (existingEntry?.type === "message" && existingEntry.role === "agent") {
      const updatedTranscript = [...transcript];
      updatedTranscript[tracked.index] = {
        ...existingEntry,
        message: isSameAgentText(existingEntry.message, message)
          ? existingEntry.message
          : message,
        eventId,
        attachments,
      };
      tracked.isStreaming = false;
      return updatedTranscript;
    }
  }

  const index = transcript.length;
  state.set(responseId, { index, isStreaming: false });
  return [
    ...transcript,
    {
      type: "message",
      role: "agent",
      message,
      isText,
      conversationIndex,
      eventId,
      responseId,
      attachments,
    },
  ];
}

function startAgentStream(
  transcript: TranscriptEntry[],
  state: AgentResponseState,
  responseId: string,
  eventId: number,
  isText: boolean,
  conversationIndex: number
): TranscriptEntry[] {
  if (state.has(responseId)) return transcript;

  const index = transcript.length;
  state.set(responseId, { index, isStreaming: true });
  return [
    ...transcript,
    {
      type: "message",
      role: "agent",
      message: "",
      isText,
      conversationIndex,
      eventId,
      responseId,
    },
  ];
}

function appendAgentDelta(
  transcript: TranscriptEntry[],
  state: AgentResponseState,
  responseId: string,
  text: string
): TranscriptEntry[] {
  const tracked = state.get(responseId);
  if (!tracked?.isStreaming || !text) return transcript;

  const entry = transcript[tracked.index];
  if (entry?.type !== "message" || entry.role !== "agent") return transcript;

  const updatedTranscript = [...transcript];
  updatedTranscript[tracked.index] = {
    ...entry,
    message: entry.message + text,
  };
  return updatedTranscript;
}

function createLegacyAgentResponseState(): LegacyAgentResponseState {
  return {
    pending: [],
    active: null,
    unmatchedResponse: null,
    ignoredResponse: null,
  };
}

function findPendingLegacyStream(
  transcript: TranscriptEntry[],
  state: LegacyAgentResponseState,
  eventId: number,
  message: string
): LegacyAgentStream | undefined {
  const strippedMessage = stripSpokenMarkdown(message);
  const candidates = state.pending.filter(stream => {
    const entry = transcript[stream.index];
    return (
      stream.eventId === eventId &&
      entry?.type === "message" &&
      entry.role === "agent" &&
      entry.eventId === eventId
    );
  });
  const textAt = (stream: LegacyAgentStream) => {
    const entry = transcript[stream.index];
    return entry?.type === "message" ? entry.message : "";
  };
  const streamed = candidates.filter(stream => textAt(stream).trim()).reverse();
  const active =
    state.active && "index" in state.active ? state.active : undefined;

  return (
    candidates.find(stream => isSameAgentText(textAt(stream), message)) ??
    streamed.find(stream =>
      strippedMessage.startsWith(stripSpokenMarkdown(textAt(stream)))
    ) ??
    (active && candidates.includes(active) && textAt(active)
      ? active
      : undefined) ??
    candidates.find(stream => !textAt(stream).trim()) ??
    candidates[0]
  );
}

function finalizeLegacyAgentResponse(
  transcript: TranscriptEntry[],
  state: LegacyAgentResponseState,
  message: string,
  eventId: number,
  isText: boolean,
  conversationIndex: number,
  attachments?: MessageAttachment[]
): TranscriptEntry[] {
  const ignored = state.ignoredResponse;
  if (ignored && ignored.eventId === eventId && ignored.message === message) {
    state.ignoredResponse = null;
    return transcript;
  }

  const stream = findPendingLegacyStream(transcript, state, eventId, message);
  if (stream) {
    const existingEntry = transcript[stream.index];
    const streamedText =
      existingEntry?.type === "message" ? existingEntry.message : "";
    const updatedTranscript = [...transcript];
    updatedTranscript[stream.index] = {
      type: "message",
      role: "agent",
      message: isSameAgentText(streamedText, message) ? streamedText : message,
      isText,
      conversationIndex,
      eventId,
      attachments,
    };
    state.pending = state.pending.filter(candidate => candidate !== stream);
    if (state.active === stream) state.active = null;
    return updatedTranscript;
  }

  const index = transcript.length;
  state.unmatchedResponse = { index, eventId, message };
  return [
    ...transcript,
    {
      type: "message",
      role: "agent",
      message,
      isText,
      conversationIndex,
      eventId,
      attachments,
    },
  ];
}

function startLegacyAgentStream(
  transcript: TranscriptEntry[],
  state: LegacyAgentResponseState,
  eventId: number,
  isText: boolean,
  conversationIndex: number
): TranscriptEntry[] {
  const unmatched = state.unmatchedResponse;
  const unmatchedEntry =
    unmatched == null ? undefined : transcript[unmatched.index];
  if (
    unmatched &&
    unmatched.eventId === eventId &&
    unmatched.index === transcript.length - 1 &&
    unmatchedEntry?.type === "message" &&
    unmatchedEntry.role === "agent" &&
    unmatchedEntry.message.trim()
  ) {
    state.unmatchedResponse = null;
    state.active = { eventId };
    state.ignoredResponse = { eventId, message: unmatched.message };
    return transcript;
  }

  const stream = { index: transcript.length, eventId };
  state.ignoredResponse = null;
  state.pending.push(stream);
  state.active = stream;
  return [
    ...transcript,
    {
      type: "message",
      role: "agent",
      message: "",
      isText,
      conversationIndex,
      eventId,
    },
  ];
}

function appendLegacyAgentDelta(
  transcript: TranscriptEntry[],
  state: LegacyAgentResponseState,
  eventId: number,
  text: string
): TranscriptEntry[] {
  const active = state.active;
  if (!active || !("index" in active) || active.eventId !== eventId || !text) {
    return transcript;
  }

  const entry = transcript[active.index];
  if (entry?.type !== "message" || entry.role !== "agent") return transcript;

  const updatedTranscript = [...transcript];
  updatedTranscript[active.index] = {
    ...entry,
    message: entry.message + text,
  };
  return updatedTranscript;
}

function firstMessageRichContentEntries(
  richContent: FirstMessageRichContent | null
): TranscriptEntry[] {
  if (!richContent) {
    return [];
  }
  return [
    {
      type: "rich_content",
      component: richContent.component,
      props: richContent.props,
      eventId: 1,
      richContentId: "first_message",
      conversationIndex: 0,
    },
  ];
}

export function ConversationProvider({ children }: ConversationProviderProps) {
  const value = useConversationSetup();

  // Automatically disconnect the conversation after 10 minutes of no messages
  useSignalEffect(() => {
    if (value.conversationTextOnly.value === true) {
      value.transcript.value;
      const id = setTimeout(
        () => {
          value.disconnectSession();
        },
        10 * 60 * 1000 // 10 minutes
      );
      return () => {
        clearTimeout(id);
      };
    }
  });

  return (
    <ConversationContext.Provider value={value}>
      {children}
    </ConversationContext.Provider>
  );
}

export function useConversation() {
  return useContextSafely(ConversationContext);
}

// A conversation waiting to resume was already started behind the terms
export function useRequestTermsForNewConversation() {
  const { hasStoredSession, pendingNavigationResume } = useConversation();
  const terms = useTerms();
  return useCallback(async () => {
    if (!hasStoredSession.peek() && !pendingNavigationResume.peek()) {
      await terms.requestTerms();
    }
  }, [terms, hasStoredSession, pendingNavigationResume]);
}

// Connecting blocks the page, so the launcher only resizes once the call is live
export function useLauncherIdle() {
  const { status } = useConversation();
  return useComputed(
    () => status.value === "disconnected" || status.value === "connecting"
  );
}

export function useCallButtonDisabled() {
  const { status } = useConversation();
  return useComputed(
    () => status.value === "disconnecting" || status.value === "connecting"
  );
}

/**
 * Wraps every function in `options` so it is a no-op once `isCurrent` reports
 * false. A call that was abandoned (the widget unmounted, or the session was
 * disconnected while it was connecting) stays open until its handshake finishes
 * and is closed then, and may deliver events in between. Those belong to no
 * live conversation, so none may touch widget state: that would rewrite the
 * transcript, overwrite the stored session token or reset the feedback state
 * of whatever replaced it.
 *
 * Guarding the whole set here, rather than each callback, means a callback
 * added later is covered too. `onConversationCreated` is the one exception: it
 * acts on the new call itself, which is closed right after if abandoned.
 */
function onlyWhileCurrent<T extends object>(
  isCurrent: () => boolean,
  options: T
): T {
  const guarded: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(options)) {
    guarded[name] =
      typeof value === "function" && name !== "onConversationCreated"
        ? (...args: unknown[]) => {
            if (isCurrent()) return value(...args);
          }
        : value;
  }
  return guarded as T;
}

/** Rejects a connect lock whose call was closed because it was abandoned. */
class AbandonedStart extends Error {
  constructor() {
    super("The call was abandoned while it was connecting");
    this.name = "AbandonedStart";
  }
}

function useConversationSetup() {
  const conversationRef = useRef<Conversation | null>(null);
  const lockRef = useRef<Promise<Conversation> | null>(null);
  // Bumped whenever an in-flight connect must be abandoned: the widget
  // unmounted or the session was disconnected while still connecting. A start
  // that resolves under a newer epoch closes the call it just opened, as
  // nothing is left to own it.
  const startEpochRef = useRef(0);
  const receivedFirstMessageRef = useRef(false);
  const agentResponseStateRef = useRef<AgentResponseState>(new Map());
  const legacyAgentResponseStateRef = useRef(createLegacyAgentResponseState());
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shadowHost = useShadowHost();

  const widgetConfig = useWidgetConfig();
  const firstMessage = useFirstMessage();
  const firstMessageRichContent = useFirstMessageRichContent();
  const stripFirstMessageAudioTags = useStripFirstMessageAudioTags();
  const terms = useTerms();
  const config = useSessionConfig();

  // Helper function to clear typing timer
  const clearTypingTimer = () => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  };

  // Stop the conversation when the component unmounts.
  // This can happen when the widget is used inside another framework.
  useEffect(() => {
    return () => {
      startEpochRef.current++;
      conversationRef.current?.endSession();
      clearTypingTimer();
    };
  }, []);

  const conversation = useMemo(() => {
    const status = signal<Status>("disconnected");
    const isDisconnected = computed(() => status.value === "disconnected");

    const mode = signal<Mode>("listening");
    const isSpeaking = computed(() => mode.value === "speaking");

    const error = signal<ConversationError | null>(null);
    const lastId = signal<string | null>(null);
    const canSendFeedback = signal(false);

    const firstMessageEntries = (): TranscriptEntry[] =>
      firstMessageRichContentEntries(firstMessageRichContent.peek());

    const transcript = signal<TranscriptEntry[]>(firstMessageEntries());
    const speechReveal = new SpeechReveal(transcript);
    const agentThinking = new AgentThinking();
    const conversationIndex = signal(0);
    const conversationTextOnly = signal<boolean | null>(null);
    const isAgentTyping = signal(false);
    const isExternalAgentMode = signal(false);
    // Whether the AI agent owes a reply to the user's last message
    const isAwaitingReply = signal(false);
    // Voice calls only, and not while a human agent has taken over
    const onUserTurnEnded = () => {
      if (conversationTextOnly.peek() === false && !isExternalAgentMode.peek())
        agentThinking.onUserTurnEnded();
    };
    const queueStatus = signal<string | null>(null);
    // Unknown statuses mean "not held" so a new backend status cannot lock the UI.
    const isHeldInQueue = computed(
      () => queueStatus.value === "waiting" || queueStatus.value === "timed_out"
    );
    // "timed_out" still counts as held: the server sends it just before
    // closing, so the UI keeps showing waiting until the disconnect lands.
    const isWaitingForAgent = computed(
      () => isHeldInQueue.value && !isDisconnected.value
    );

    const setAgentTyping = (typing: boolean, durationMs?: number | null) => {
      clearTypingTimer();
      isAgentTyping.value = typing;

      if (typing && durationMs) {
        typingTimerRef.current = setTimeout(() => {
          isAgentTyping.value = false;
        }, durationMs);
      }
    };

    const resetAgentResponseState = () => {
      agentResponseStateRef.current = new Map();
      legacyAgentResponseStateRef.current = createLegacyAgentResponseState();
    };

    // Stays set after a disconnect so the replayed transcript keeps hiding
    // the locally rendered greeting until the next fresh start.
    const isResumedSession = signal(false);
    const isResuming = signal(false);
    const storedSession = createStoredSession(config);
    // Set once the workspace refuses persistent sessions, so later starts in
    // this widget instance skip the refused handshake.
    let persistenceUnavailable = false;
    // Applied once the conversation exists, so a mute while connecting holds.
    let micMuted = false;

    const navigationResumeStore = createNavigationResumeStore(config, {
      voiceResume: !!widgetConfig.peek().voice_resume,
    });
    const pendingNavigationResume = navigationResumeStore.pending;
    const navigationResumeMicMuted = signal(false);
    const resumePromptEntry = (): TranscriptEntry => ({
      type: "resume_prompt",
      conversationIndex: conversationIndex.peek(),
    });
    let greetingOverrideRefused = false;
    let voiceSessionToken: string | null = null;
    const initialResume = pendingNavigationResume.peek();
    if (initialResume?.turns.length) {
      transcript.value = [
        ...toTranscriptEntries(initialResume, conversationIndex.peek()),
        resumePromptEntry(),
      ];
    }

    const value = {
      status,
      isSpeaking,
      mode,
      isDisconnected,
      lastId,
      error,
      canSendFeedback,
      conversationIndex,
      conversationTextOnly,
      transcript,
      isAgentTyping,
      isAwaitingReply,
      isAgentThinking: agentThinking.isThinking,
      isExternalAgentMode,
      queueStatus,
      isWaitingForAgent,
      isResumedSession,
      isResuming,
      hasStoredSession: storedSession.hasStoredSession,
      pendingNavigationResume,
      navigationResumeMicMuted,
      startSession: async (
        element: HTMLElement | null,
        initialMessage?: string,
        initialMessageOptions?: SendUserMessageOptions,
        resumeToken?: string,
        continuedCall?: NavigationResumeRecord | null
      ): Promise<string | undefined> => {
        const epoch = startEpochRef.current;
        // A message typed after a disconnect continues the stored text
        // conversation instead of opening a second one. Starting a voice
        // call is a new conversation, so it never resumes.
        const resume =
          resumeToken ?? (initialMessage ? storedSession.read() : null);
        // Typing also answers the offer; any other call start spends it.
        const navigationResume =
          continuedCall ??
          (initialMessage ? pendingNavigationResume.peek() : null);
        if (!navigationResume) {
          pendingNavigationResume.value = null;
        }
        // A call that kept its session rejoins it, history and all.
        const rejoinToken = continuedCall?.persistentSessionToken ?? null;
        const retry = () =>
          value.startSession(
            element,
            initialMessage,
            initialMessageOptions,
            undefined,
            continuedCall
          );
        const greetingRefused = (cause: unknown) => {
          if (!navigationResume || greetingOverrideRefused) return false;
          greetingOverrideRefused = isFirstMessageOverrideRefused(cause);
          return greetingOverrideRefused;
        };
        // A refusal before this start returns retries once the start settles.
        let started = false;
        let refusedBeforeStart = false;
        // A WebRTC call closes without a reason, so this event is the only signal.
        let guardrailTriggered = false;
        if (resume || navigationResume) {
          // The stored conversation was started behind the terms gate, so a
          // resume does not ask again.
          terms.acceptTerms();
        } else {
          await terms.requestTerms();
        }

        // Resolved before the guards below on purpose: nothing may be awaited
        // between checking `lockRef` and taking it in `Conversation.startSession`
        // further down, or two starts that waited on the terms together would
        // both pass the guard and open two calls.
        const userId = config.peek().userId || (await getOrCreateUserId());

        if (epoch !== startEpochRef.current) {
          // Unmounted or disconnected while waiting; nothing was started.
          return;
        }

        if (conversationRef.current?.isOpen()) {
          return conversationRef.current.getId();
        }

        if (lockRef.current) {
          // A message typed while a connect is in flight rides on that
          // connection instead of being dropped.
          if (initialMessage) {
            value.sendUserMessage(initialMessage, initialMessageOptions);
          }
          try {
            const conversation = await lockRef.current;
            return conversation.getId();
          } catch (cause) {
            // The connect we joined was abandoned and closed; there is no call.
            if (cause instanceof AbandonedStart) return;
            throw cause;
          }
        }

        let processedConfig = structuredClone(config.peek());
        processedConfig.userId ||= userId;

        // If the user started the conversation with a text message, and the
        // agent supports it, switch to text-only mode. The stored session is
        // always a text conversation, so resuming it is text-only too; a
        // continued call stays voice, even when it rejoins its session.
        if (
          (initialMessage &&
            !continuedCall &&
            widgetConfig.value.supports_text_only) ||
          resume
        ) {
          processedConfig.textOnly = true;
          if (!widgetConfig.value.text_only) {
            processedConfig.overrides ??= {};
            processedConfig.overrides.conversation ??= {};
            processedConfig.overrides.conversation.textOnly = true;
          }
        }
        // Skips the greeting; the agent must allow first message overrides.
        if (
          navigationResume &&
          !rejoinToken &&
          firstMessage.peek() &&
          !greetingOverrideRefused
        ) {
          processedConfig.overrides ??= {};
          processedConfig.overrides.agent ??= {};
          processedConfig.overrides.agent.firstMessage = "";
        }
        configurePersistentSession(processedConfig, {
          resume: resume ?? rejoinToken,
          // A voice call ends with its connection, so xi has nothing to relay.
          resumeOnly: !processedConfig.textOnly,
          voiceResume: !!widgetConfig.value.voice_resume,
          unavailable: persistenceUnavailable,
        });
        if (
          !(processedConfig.persistentSession && processedConfig.textOnly) &&
          storedSession.hasStoredSession.peek()
        ) {
          // A voice call cannot continue the paused text conversation, so
          // starting one abandons it.
          storedSession.clear();
        }

        try {
          processedConfig = triggerCallEvent(
            shadowHost.value ?? element,
            processedConfig
          );
        } catch (error) {
          console.error(
            "[ConversationalAI] Error triggering call event:",
            error
          );
        }

        // The transcript still holds this conversation when the socket dropped
        // mid-chat; only a reload starts from the replayed history.
        const keepTranscript =
          !!resume &&
          transcript
            .peek()
            .some(
              entry =>
                entry.type === "message" &&
                entry.conversationIndex === conversationIndex.peek()
            );

        conversationTextOnly.value = processedConfig.textOnly ?? false;
        queueStatus.value = null;
        resetAgentResponseState();
        isResuming.value = !!resume || !!rejoinToken;
        // A kept transcript renders its greeting as before; a replayed one
        // holds the greeting as a stored row.
        if (!keepTranscript) {
          isResumedSession.value = !!resume || !!navigationResume;
        }
        // No greeting is sent on resume.
        receivedFirstMessageRef.current = !!resume || !!navigationResume;
        speechReveal.reset();
        transcript.value = [
          ...(keepTranscript
            ? transcript.peek()
            : navigationResume
              ? toTranscriptEntries(navigationResume, conversationIndex.peek())
              : resume
                ? []
                : firstMessageEntries()),
          ...(initialMessage
            ? [
                {
                  type: "message",
                  role: "user",
                  message: initialMessage,
                  isText: true,
                  conversationIndex: conversationIndex.peek(),
                } satisfies TranscriptEntry,
              ]
            : []),
        ];
        isAwaitingReply.value = !!initialMessage;
        // WebRTC reports no playback, so its messages are shown in full
        const transcriptSpeechSync =
          !!widgetConfig.value.transcript_speech_sync_enabled &&
          processedConfig.connectionType !== "webrtc";

        // An earlier call's token must not be saved for this one.
        voiceSessionToken = rejoinToken;
        let lock: Promise<Conversation> | null = null;
        try {
          const sessionOptions: Parameters<
            typeof Conversation.startSession
          >[0] = {
            ...processedConfig,
            onConversationCreated: conversation => {
              if (micMuted && conversation.type === "voice") {
                conversation.setMicMuted(true);
              }
            },
            onModeChange: props => {
              mode.value = props.mode;
              speechReveal.onModeChange(props.mode);
              agentThinking.onModeChange(props.mode);
            },
            onStatusChange: props => {
              status.value = props.status;
            },
            onCanSendFeedbackChange: props => {
              canSendFeedback.value = props.canSendFeedback;
            },
            onConversationMetadata: ({ persistent_session_token }) => {
              if (!persistent_session_token) return;
              if (processedConfig.textOnly) {
                storedSession.store(persistent_session_token);
              } else {
                voiceSessionToken = persistent_session_token;
              }
            },
            onConversationHistory: ({ rows }) => {
              if (keepTranscript) return;
              // Replayed rows predate everything this segment has added, such
              // as the message that triggered the resume, and replace the turns
              // a continued call showed while it was offered.
              const added = transcript
                .peek()
                .slice(rejoinToken ? (navigationResume?.turns.length ?? 0) : 0);
              transcript.value = [
                ...historyToTranscript(
                  rows,
                  conversationIndex.peek(),
                  !!firstMessage.peek() && stripFirstMessageAudioTags.peek(),
                  !!processedConfig.textOnly
                ),
                ...added,
              ];
            },
            onMessage: ({
              role,
              message,
              event_id,
              response_id,
              attachments,
            }) => {
              // Event ids restart on resume and no greeting is sent, so the
              // first reply of a resumed segment carries this id.
              if (
                !resume &&
                !navigationResume &&
                firstMessage.peek() &&
                conversationTextOnly.peek() === true &&
                role === "agent" &&
                event_id === FIRST_MESSAGE_EVENT_ID
              ) {
                receivedFirstMessageRef.current = true;
                // The configured first message is already rendered locally in
                // text mode, so ignore the server copy.
                return;
              } else if (role === "agent") {
                receivedFirstMessageRef.current = true;
                setAgentTyping(false);
              }

              if (role === "agent") {
                const currentTranscript = transcript.peek();
                const isText = conversationTextOnly.peek() === true;
                const currentConversationIndex = conversationIndex.peek();
                if (response_id == null) {
                  transcript.value = finalizeLegacyAgentResponse(
                    currentTranscript,
                    legacyAgentResponseStateRef.current,
                    message,
                    event_id,
                    isText,
                    currentConversationIndex,
                    attachments
                  );
                } else {
                  transcript.value = finalizeAgentResponse(
                    currentTranscript,
                    agentResponseStateRef.current,
                    response_id,
                    message,
                    event_id,
                    isText,
                    currentConversationIndex,
                    attachments
                  );
                }
                if (!isText) {
                  speechReveal.onAgentMessage(event_id);
                }
                return;
              }

              // The agent is done talking once the user has replied
              speechReveal.finishAll();
              onUserTurnEnded();

              const currentTranscript = transcript.peek();
              transcript.value = [
                ...currentTranscript,
                {
                  type: "message",
                  role,
                  message,
                  isText: conversationTextOnly.peek() === true,
                  conversationIndex: conversationIndex.peek(),
                  eventId: event_id,
                  attachments,
                },
              ];
            },
            onAgentChatResponsePart: ({
              text,
              type,
              event_id,
              response_id,
            }) => {
              // Voice conversations render `agent_response` transcripts only.
              if (conversationTextOnly.peek() !== true) return;

              if (firstMessage.peek() && !receivedFirstMessageRef.current) {
                // Ignore the opening frame of the configured first-message
                // stream, then allow the actual reply stream through.
                receivedFirstMessageRef.current = true;
                return;
              }
              setAgentTyping(false);

              const currentTranscript = transcript.peek();
              const isText = conversationTextOnly.peek() === true;
              const currentConversationIndex = conversationIndex.peek();
              if (response_id == null) {
                const legacyState = legacyAgentResponseStateRef.current;
                if (type === "start") {
                  const updatedTranscript = startLegacyAgentStream(
                    currentTranscript,
                    legacyState,
                    event_id,
                    isText,
                    currentConversationIndex
                  );
                  if (updatedTranscript !== currentTranscript) {
                    transcript.value = updatedTranscript;
                  }
                } else if (type === "delta") {
                  const updatedTranscript = appendLegacyAgentDelta(
                    currentTranscript,
                    legacyState,
                    event_id,
                    text
                  );
                  if (updatedTranscript !== currentTranscript) {
                    transcript.value = updatedTranscript;
                  }
                } else if (
                  type === "stop" &&
                  legacyState.active?.eventId === event_id
                ) {
                  legacyState.active = null;
                }
                return;
              }

              const responseState = agentResponseStateRef.current;
              if (type === "start") {
                const updatedTranscript = startAgentStream(
                  currentTranscript,
                  responseState,
                  response_id,
                  event_id,
                  isText,
                  currentConversationIndex
                );
                if (updatedTranscript !== currentTranscript) {
                  transcript.value = updatedTranscript;
                }
              } else if (type === "delta") {
                const updatedTranscript = appendAgentDelta(
                  currentTranscript,
                  responseState,
                  response_id,
                  text
                );
                if (updatedTranscript !== currentTranscript) {
                  transcript.value = updatedTranscript;
                }
              } else if (type === "stop") {
                const tracked = responseState.get(response_id);
                if (tracked) tracked.isStreaming = false;
              }
            },
            onAudioAlignment: () => {
              if (transcriptSpeechSync) {
                speechReveal.onAlignmentReceived();
              }
            },
            onAudioAlignmentPlayback: ({ event_id, alignment }) => {
              if (transcriptSpeechSync) {
                speechReveal.onAlignmentPlayback(event_id, alignment);
              }
            },
            onInterruption: ({ event_id }) => {
              speechReveal.onInterruption(event_id);
              agentThinking.onInterruption();
            },
            onAgentToolRequest: ({
              tool_call_id,
              tool_name,
              tool_type,
              event_id,
            }) => {
              agentThinking.onToolRequest();
              transcript.value = [
                ...transcript.peek(),
                {
                  type: "agent_tool_request",
                  toolName: tool_name,
                  toolType: tool_type,
                  toolCallId: tool_call_id,
                  eventId: event_id,
                  conversationIndex: conversationIndex.peek(),
                },
              ];
            },
            onAgentToolResponse: ({ tool_call_id, is_error, event_id }) => {
              agentThinking.onToolResponse();
              transcript.value = [
                ...transcript.peek(),
                {
                  type: "agent_tool_response",
                  toolCallId: tool_call_id,
                  eventId: event_id,
                  isError: is_error,
                  conversationIndex: conversationIndex.peek(),
                },
              ];
            },
            onRichContent: ({
              component,
              props,
              event_id,
              rich_content_id,
            }) => {
              transcript.value = [
                ...transcript.peek(),
                {
                  type: "rich_content",
                  component,
                  props,
                  eventId: event_id,
                  richContentId: rich_content_id,
                  conversationIndex: conversationIndex.peek(),
                },
              ];
            },
            onAgentTyping: ({ is_typing, duration_ms }) => {
              setAgentTyping(is_typing, duration_ms);
            },
            onExternalAgentConnected: () => {
              isExternalAgentMode.value = true;
              isAwaitingReply.value = false;
              agentThinking.reset();
            },
            onExternalAgentDisconnected: () => {
              setAgentTyping(false);
              isExternalAgentMode.value = false;
            },
            onGuardrailTriggered: () => {
              guardrailTriggered = true;
            },
            // The SDK forwards unhandled server events to onDebug.
            // TODO: drop this narrowing once the SDK handles queue_status
            // explicitly (planned after the queue protocol is finalized).
            onDebug: (props: unknown) => {
              const event = props as {
                type?: string;
                queue_status_event?: { status?: unknown };
              };
              if (
                event?.type === "queue_status" &&
                typeof event.queue_status_event?.status === "string"
              ) {
                queueStatus.value = event.queue_status_event.status;
              }
            },
            onDisconnect: details => {
              // A queue timeout closes with an error; show friendly copy
              // instead of the raw close reason.
              const queueTimedOut =
                details.reason === "error" &&
                queueStatus.peek() === "timed_out";
              let failure: ConversationError | null = null;
              if (guardrailTriggered && details.reason !== "user") {
                failure = { code: "guardrail_triggered" };
              } else if (details.reason === "error" && !queueTimedOut) {
                failure = getDisconnectError(details);
              }
              // A guardrail or the time limit ends the conversation, so there
              // is nothing to resume.
              if (
                isFinalDisconnect(details) ||
                failure?.code === "guardrail_triggered" ||
                failure?.code === "time_limit_reached"
              ) {
                storedSession.clear();
              }
              receivedFirstMessageRef.current = false;
              conversationTextOnly.value = null;
              resetAgentResponseState();
              speechReveal.finishAll();
              speechReveal.reset();
              agentThinking.reset();
              clearTypingTimer();
              isAgentTyping.value = false;
              isExternalAgentMode.value = false;
              isAwaitingReply.value = false;
              // xi refuses the override after sending metadata on web calls.
              if (greetingRefused(details)) {
                if (!started) {
                  refusedBeforeStart = true;
                  return;
                }
                pendingNavigationResume.value = navigationResume;
                setTimeout(() => void retry());
                return;
              }
              // A close with the token still stored is a pause, not an end:
              // the transcript stays and the next message or the page coming
              // back to the foreground continues the conversation.
              if (storedSession.hasStoredSession.peek()) {
                if (details.reason === "error") {
                  console.warn(
                    "[ConversationalAI] Connection lost, the conversation can be resumed:",
                    details.message
                  );
                }
                return;
              }
              transcript.value = [
                ...transcript.peek(),
                failure
                  ? {
                      type: "error",
                      ...failure,
                      conversationIndex: conversationIndex.peek(),
                    }
                  : queueTimedOut
                    ? {
                        type: "queue_timeout",
                        conversationIndex: conversationIndex.peek(),
                      }
                    : {
                        type: "disconnection",
                        role: details.reason === "user" ? "user" : "agent",
                        conversationIndex: conversationIndex.peek(),
                      },
              ];
              conversationIndex.value++;
              if (failure) {
                error.value = failure;
              }
              if (details.reason === "error" && !queueTimedOut) {
                console.error(
                  "[ConversationalAI] Disconnected due to an error:",
                  details.message
                );
              }
            },
          };
          lockRef.current = lock = Conversation.startSession(
            onlyWhileCurrent(
              () => epoch === startEpochRef.current,
              sessionOptions
            )
          ).then(async connected => {
            // The widget went away, or the session was disconnected, while
            // this call was connecting. Close it instead of leaving a live
            // socket and microphone behind, and reject the shared lock so
            // every waiter (a queued message, a joined start) sees the call
            // as gone rather than receiving a conversation that is closing.
            if (epoch !== startEpochRef.current) {
              await connected.endSession().catch(cause => {
                console.warn(
                  "[ConversationalAI] Could not end an abandoned call:",
                  cause
                );
              });
              throw new AbandonedStart();
            }
            return connected;
          });

          const connected = await lock;
          conversationRef.current = connected;
          started = true;
          if (refusedBeforeStart) {
            lockRef.current = null;
            return retry();
          }
          if (navigationResume) {
            pendingNavigationResume.value = null;
            navigationResumeMicMuted.value =
              navigationResume.micMuted && !processedConfig.textOnly;
          }
          if (navigationResume || initialMessage) {
            const instance = conversationRef.current;
            // TODO: Remove the delay once BE can handle it
            setTimeout(() => {
              if (!instance.isOpen()) return;
              if (navigationResume && !rejoinToken) {
                instance.sendContextualUpdate(
                  buildResumeContext(navigationResume.turns)
                );
              }
              if (initialMessage) {
                instance.sendUserMessage(initialMessage, initialMessageOptions);
              }
            }, 100);
          }

          const id = conversationRef.current.getId();
          lastId.value = id;
          error.value = null;
          return id;
        } catch (e) {
          // An abandoned start has no UI left to report to, and must not retry.
          if (epoch !== startEpochRef.current) return;
          if (refusedBeforeStart || greetingRefused(e)) {
            lockRef.current = null;
            return retry();
          }
          if (
            navigationResume &&
            rejoinToken &&
            isPersistentSessionRefused(e)
          ) {
            // The session is gone, so continue it from the carried-over turns.
            lockRef.current = null;
            return value.startSession(
              element,
              initialMessage,
              initialMessageOptions,
              undefined,
              { ...navigationResume, persistentSessionToken: undefined }
            );
          }
          if (
            processedConfig.persistentSession &&
            isPersistentSessionRefused(e)
          ) {
            if (resume) {
              storedSession.clear();
            } else {
              persistenceUnavailable = true;
            }
            if (initialMessage || !resume) {
              // Clear the rejected promise first, otherwise the retry awaits it
              // at the top of startSession and rethrows.
              lockRef.current = null;
              return retry();
            }
          }
          if (resume && !initialMessage) {
            // An automatic resume that fails must not greet the user with an
            // error.
            console.warn(
              "[ConversationalAI] Could not resume the stored conversation:",
              e
            );
            isResumedSession.value = false;
            conversationTextOnly.value = null;
            if (keepTranscript) {
              transcript.value = [
                ...transcript.peek(),
                {
                  type: "disconnection",
                  role: "agent",
                  conversationIndex: conversationIndex.peek(),
                },
              ];
              conversationIndex.value++;
            } else {
              transcript.value = firstMessageEntries();
            }
            return;
          }
          // A queue timeout can close the connection before startSession
          // resolves.
          if (queueStatus.peek() === "timed_out") {
            transcript.value = [
              ...transcript.value,
              {
                type: "queue_timeout",
                conversationIndex: conversationIndex.peek(),
              },
            ];
          } else {
            const failure = getStartError(e);
            console.error(
              "[ConversationalAI] Could not start a conversation:",
              e
            );
            error.value = failure;
            transcript.value = [
              ...transcript.value,
              {
                type: "error",
                ...failure,
                conversationIndex: conversationIndex.peek(),
              },
            ];
          }
          if (navigationResume) {
            transcript.value = [...transcript.peek(), resumePromptEntry()];
            // A new record restarts the expiry timer this attempt held off.
            pendingNavigationResume.value = { ...navigationResume };
          }
        } finally {
          // A retry may already own the lock.
          if (!lockRef.current || lockRef.current === lock) {
            lockRef.current = null;
            isResuming.value = false;
          }
        }
      },
      resumeSession: async () => {
        const token = storedSession.read();
        if (token) {
          await value.startSession(null, undefined, undefined, token);
        }
      },
      continueNavigationCall: async (
        element: HTMLElement | null,
        message?: string,
        options?: SendUserMessageOptions
      ) => {
        return value.startSession(
          element,
          message,
          options,
          undefined,
          pendingNavigationResume.peek()
        );
      },
      storeNavigationResume: ({ micMuted }: { micMuted: boolean }) => {
        if (
          !config.peek().persistentSession &&
          !widgetConfig.peek().voice_resume
        )
          return;
        const conversation = conversationRef.current;
        if (!conversation?.isOpen()) {
          navigationResumeStore.carryOver();
          return;
        }
        if (conversationTextOnly.peek() === true) return;
        navigationResumeStore.save(transcript.peek(), {
          micMuted,
          conversationId: conversation.getId(),
          persistentSessionToken: voiceSessionToken ?? undefined,
        });
      },
      /** Ends the conversation for good; a persistent session is forgotten. */
      endSession: async () => {
        storedSession.clear();
        voiceSessionToken = null;
        navigationResumeStore.clear();
        // Declining an interrupted call shows its end screen; nothing is live.
        const pending = pendingNavigationResume.peek();
        if (pending && !lockRef.current) {
          pendingNavigationResume.value = null;
          lastId.value = pending.conversationId ?? null;
          transcript.value = [
            ...transcript
              .peek()
              .filter(entry => entry.type !== "resume_prompt"),
            {
              type: "disconnection",
              role: "user",
              conversationIndex: conversationIndex.peek(),
            },
          ];
          conversationIndex.value++;
          return;
        }
        await value.disconnectSession();
      },
      /** Closes the connection but keeps a persistent session resumable. */
      disconnectSession: async () => {
        // A connect still in flight has no conversation to close yet; flag it
        // so it closes itself once it resolves.
        if (lockRef.current) {
          startEpochRef.current++;
          // Release the lock and report disconnected right away: the abandoned
          // connect closes itself later, and until then a foreground resume
          // must neither join it nor see a "connecting" status and skip.
          lockRef.current = null;
          status.value = "disconnected";
        }
        const conversation = conversationRef.current;
        conversationRef.current = null;
        await conversation?.endSession();
      },
      getInputVolume: () => {
        return conversationRef.current?.getInputVolume() ?? 0;
      },
      getOutputVolume: () => {
        return conversationRef.current?.getOutputVolume() ?? 0;
      },
      // Mode effects run inside the SDK's disconnect, so skip a closed conversation
      setVolume: (volume: number) => {
        const conversation = conversationRef.current;
        if (conversation?.isOpen()) conversation.setVolume({ volume });
      },
      setMicMuted: (muted: boolean) => {
        micMuted = muted;
        const conversation = conversationRef.current;
        if (conversation?.isOpen()) conversation.setMicMuted(muted);
      },
      sendFeedback: (like: boolean) => {
        conversationRef.current?.sendFeedback(like);
      },
      sendUserMessage: (text: string, options?: SendUserMessageOptions) => {
        // The orchestrator discards messages sent while held in the queue.
        if (isWaitingForAgent.peek()) return;
        const pendingConnect = lockRef.current;
        if (conversationRef.current?.isOpen()) {
          conversationRef.current.sendUserMessage(text, options);
        } else if (pendingConnect) {
          // Typed while a resume is still connecting. A failed connect
          // reports itself through startSession, so nothing to add here.
          void pendingConnect
            .then(conversation => {
              // TODO: Remove the delay once BE can handle it
              setTimeout(
                () => conversation.sendUserMessage(text, options),
                100
              );
            })
            .catch(cause => {
              // Disconnected or unmounted meanwhile: the message has nowhere
              // to go, and must not reopen the call that was just closed.
              if (cause instanceof AbandonedStart) return;
              // startSession has already handled the failed resume by now, so
              // the message starts over like one typed after a disconnect.
              void value.startSession(null, text, options);
            });
        }
        transcript.value = [
          ...transcript.value,
          {
            type: "message",
            role: "user",
            message: text,
            isText: true,
            conversationIndex: conversationIndex.peek(),
          },
        ];
        isAwaitingReply.value = !isExternalAgentMode.peek();
        onUserTurnEnded();
      },
      sendMultimodalMessage: (input: {
        text?: string;
        file: TranscriptFileInput & { fileId: string };
      }) => {
        if (isWaitingForAgent.peek()) return;
        const trimmed = input.text?.trim() ?? "";
        const { fileId, ...fileInput } = input.file;
        conversationRef.current?.sendMultimodalMessage({
          text: trimmed || undefined,
          fileId,
        });
        transcript.value = [
          ...transcript.value,
          {
            type: "message",
            role: "user",
            message: trimmed,
            isText: true,
            conversationIndex: conversationIndex.peek(),
            fileInput,
          },
        ];
        isAwaitingReply.value = !isExternalAgentMode.peek();
        onUserTurnEnded();
      },
      sendUserActivity: () => {
        conversationRef.current?.sendUserActivity();
      },
      sendContextualUpdate: (text: string) => {
        conversationRef.current?.sendContextualUpdate(text);
      },
      addModeToggleEntry: (mode: ConversationMode) => {
        // Only add entry if conversation is active
        if (!conversationRef.current?.isOpen()) return;
        transcript.value = [
          ...transcript.value,
          {
            type: "mode_toggle",
            mode,
            conversationIndex: conversationIndex.peek(),
          },
        ];
      },
    };
    return value;
  }, [config]);

  // An offer left unanswered ends like a declined one, showing the end screen and
  // its rating, once its call can no longer be continued.
  useSignalEffect(() => {
    const pending = conversation.pendingNavigationResume.value;
    if (!pending) return;
    const timer = setTimeout(
      () => {
        if (conversation.pendingNavigationResume.peek() && !lockRef.current) {
          void conversation.endSession();
        }
      },
      Math.max(0, navigationResumeExpiresAt(pending) - Date.now())
    );
    return () => clearTimeout(timer);
  });

  useSignalEffect(() => {
    const richContent = firstMessageRichContent.value;
    if (conversation.status.value !== "disconnected") {
      return;
    }
    const isGreetingOnly = conversation.transcript
      .peek()
      .every(
        entry =>
          entry.type === "rich_content" &&
          entry.richContentId === "first_message"
      );
    if (!isGreetingOnly) {
      return;
    }
    conversation.transcript.value = firstMessageRichContentEntries(richContent);
  });

  return conversation;
}

async function getOrCreateUserId(): Promise<string> {
  const STORAGE_KEY = "elevenlabs_convai_user_id";
  let userId = localStorage.getItem(STORAGE_KEY);

  if (!userId) {
    try {
      const fp = await FingerprintJS.load();
      const result = await fp.get();
      userId = result.visitorId;
    } catch (error) {
      console.warn(
        "[ConversationalAI] FingerprintJS failed, falling back to random UUID:",
        error
      );
      userId = crypto.randomUUID();
    }
    localStorage.setItem(STORAGE_KEY, userId);
  }
  return userId;
}

function triggerCallEvent(
  element: HTMLElement | null,
  config: SessionConfig
): SessionConfig {
  try {
    const event = new CustomEvent("elevenlabs-convai:call", {
      bubbles: true,
      composed: true,
      detail: { config },
    });
    element?.dispatchEvent(event);
    return event.detail.config;
  } catch (e) {
    console.error("[ConversationalAI] Could not trigger call event:", e);
    return config;
  }
}
