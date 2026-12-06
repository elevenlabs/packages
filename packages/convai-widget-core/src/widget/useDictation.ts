import {
  CommitStrategy,
  RealtimeConnection,
  RealtimeEvents,
  Scribe,
} from "@elevenlabs/client";
import { Signal, useComputed, useSignal } from "@preact/signals";
import { useCallback, useEffect, useRef } from "preact/compat";
import { useAttribute } from "../contexts/attributes";
import { useServerLocation } from "../contexts/server-location";
import { createDripFeeder, type DripFeeder } from "./dictation/dripFeeder";

type DictationState = "idle" | "starting" | "dictating" | "stopping";

interface DictationTokenResponse {
  token: string;
  model_id: string;
}

const FINAL_COMMIT_TIMEOUT_MS = 1500;
const PREVIOUS_TEXT_MAX_CHARS = 500;
// The session cap and silence end dictation without being failures.
const QUIET_ENDINGS = new Set([
  "session_time_limit_exceeded",
  "insufficient_audio_activity",
]);

function joinText(...parts: string[]): string {
  return parts
    .map(part => part.trim())
    .filter(Boolean)
    .join(" ");
}

function dictationTokenUrl(
  serverUrl: string,
  agentId: string | undefined,
  signedUrl: string | undefined
): string | null {
  let id = agentId;
  let signature: string | null = null;
  if (signedUrl) {
    const params = new URL(signedUrl).searchParams;
    id = params.get("agent_id") ?? agentId;
    signature = params.get("conversation_signature");
  }
  if (!id) return null;
  const url = new URL(
    `${serverUrl}/v1/convai/agents/${encodeURIComponent(id)}/widget/dictation-token`
  );
  if (signature) url.searchParams.set("conversation_signature", signature);
  return url.toString();
}

async function fetchDictationToken(
  url: string
): Promise<DictationTokenResponse> {
  const response = await fetch(url, { method: "POST" });
  if (!response.ok) {
    throw new Error(`Dictation token request failed: ${response.status}`);
  }
  return response.json();
}

/** Streams the microphone to Scribe and writes the transcript into `userMessage` after what was already typed. */
export function useDictation(userMessage: Signal<string>, onError: () => void) {
  const { serverUrl, webSocketUrl } = useServerLocation();
  const agentId = useAttribute("agent-id");
  const signedUrl = useAttribute("signed-url");
  const state = useSignal<DictationState>("idle");
  // Each start gets a fresh session object, so events from an ended one are ignored.
  const sessionRef = useRef<object | null>(null);
  const connectionRef = useRef<RealtimeConnection | null>(null);
  const feederRef = useRef<DripFeeder | null>(null);

  const end = useCallback(() => {
    sessionRef.current = null;
    feederRef.current?.flush();
    feederRef.current = null;
    connectionRef.current?.close();
    connectionRef.current = null;
    state.value = "idle";
  }, [state]);

  const start = useCallback(async () => {
    if (state.peek() !== "idle") return;
    const url = dictationTokenUrl(
      serverUrl.peek(),
      agentId.peek(),
      signedUrl.peek()
    );
    if (!url) return;

    const session = {};
    sessionRef.current = session;
    state.value = "starting";
    const isCurrent = () => sessionRef.current === session;
    const fail = () => {
      if (!isCurrent()) return;
      end();
      onError();
    };

    const typed = userMessage.peek();
    let committed = "";
    // Words land one at a time so each gets its own caret reveal
    const feeder = createDripFeeder(spoken => {
      userMessage.value = joinText(typed, spoken);
    });
    feederRef.current = feeder;
    const render = (partial = "") => {
      feeder.setTarget(joinText(committed, partial));
    };

    let token: DictationTokenResponse;
    try {
      token = await fetchDictationToken(url);
    } catch {
      fail();
      return;
    }
    if (!isCurrent()) return;

    const connection = Scribe.connect({
      token: token.token,
      modelId: token.model_id,
      baseUri: webSocketUrl.peek(),
      commitStrategy: CommitStrategy.VAD,
      previousText: typed.slice(-PREVIOUS_TEXT_MAX_CHARS) || undefined,
      microphone: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    connectionRef.current = connection;
    state.value = "dictating";

    connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, ({ text }) => {
      if (isCurrent()) render(text);
    });
    connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, ({ text }) => {
      if (!isCurrent()) return;
      committed = joinText(committed, text);
      render();
      if (state.peek() === "stopping") end();
    });
    connection.on(RealtimeEvents.ERROR, error => {
      const quiet =
        "message_type" in error && QUIET_ENDINGS.has(error.message_type);
      if (quiet) {
        if (isCurrent()) end();
      } else {
        fail();
      }
    });
    connection.on(RealtimeEvents.CLOSE, () => {
      if (isCurrent()) end();
    });
  }, [
    state,
    serverUrl,
    webSocketUrl,
    agentId,
    signedUrl,
    userMessage,
    end,
    onError,
  ]);

  // Commits what was heard so far, keeping the partial text if the commit doesn't arrive in time.
  const stop = useCallback(() => {
    const connection = connectionRef.current;
    if (state.peek() !== "dictating" || !connection) {
      end();
      return;
    }
    state.value = "stopping";
    const session = sessionRef.current;
    setTimeout(() => {
      if (sessionRef.current === session) end();
    }, FINAL_COMMIT_TIMEOUT_MS);
    try {
      connection.mute();
      connection.commit();
    } catch {
      end();
    }
  }, [state, end]);

  useEffect(() => end, [end]);

  return {
    isActive: useComputed(() => state.value !== "idle"),
    isStarting: useComputed(() => state.value === "starting"),
    start,
    stop,
    cancel: end,
  };
}

export type Dictation = ReturnType<typeof useDictation>;
