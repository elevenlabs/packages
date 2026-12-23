import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { WebSocketConnection } from "./WebSocketConnection.js";
import type { PongEvent } from "./events.js";
import type { SessionConfig } from "./BaseConnection.js";

type EventHandler = (event: any) => void;

describe("WebSocketConnection", () => {
  let listeners: Map<string, EventHandler[]>;
  let mockSocket: Record<string, any>;

  beforeEach(() => {
    listeners = new Map();
    mockSocket = {
      addEventListener: vi.fn((type: string, handler: EventHandler) => {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type)!.push(handler);
      }),
      removeEventListener: vi.fn(),
      send: vi.fn(),
      close: vi.fn(),
    };
    vi.stubGlobal(
      "WebSocket",
      vi.fn(function WebSocket() {
        return mockSocket;
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function emit(type: string, event: any) {
    for (const handler of listeners.get(type) ?? []) {
      handler(event);
    }
  }

  const defaultMetadata = {
    conversation_id: "test-conv-id",
    agent_output_audio_format: "pcm_16000",
    user_input_audio_format: "pcm_16000",
  };

  async function createConnection(
    config: SessionConfig = {
      agentId: "test-agent",
      connectionType: "websocket",
    }
  ): Promise<WebSocketConnection> {
    const promise = WebSocketConnection.create(config);

    // Simulate the WebSocket handshake: open → config message
    emit("open", {});
    emit("message", {
      data: JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: defaultMetadata,
      }),
    });

    return promise;
  }

  describe("self-hosted orchestrator sessions", () => {
    const orchestrator = {
      url: "wss://orchestrator.internal/sagemaker/convai/conversation",
      agentConfig: { name: "test-agent" },
    };

    async function createOrchestratorConnection(): Promise<WebSocketConnection> {
      const promise = WebSocketConnection.create({ orchestrator });

      emit("open", {});
      emit("message", {
        data: JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: "test-conv-id",
            agent_output_audio_format: "pcm_16000",
            user_input_audio_format: "pcm_16000",
          },
        }),
      });

      return promise;
    }

    it("connects to the configured URL without subprotocols", async () => {
      await createOrchestratorConnection();

      expect(globalThis.WebSocket).toHaveBeenCalledWith(
        orchestrator.url,
        undefined
      );
    });

    it("sends the enclave setup config before the initiation message", async () => {
      await createOrchestratorConnection();

      expect(mockSocket.send).toHaveBeenCalledTimes(2);
      const first = JSON.parse(mockSocket.send.mock.calls[0][0]);
      const second = JSON.parse(mockSocket.send.mock.calls[1][0]);
      expect(first.type).toBe("enclave_setup_config");
      expect(first.agent_config_dict).toEqual({ name: "test-agent" });
      expect(second.type).toBe("conversation_initiation_client_data");
    });
  });

  it("adds the persistent session params to the URL", async () => {
    await createConnection({
      agentId: "test-agent",
      connectionType: "websocket",
      persistentSession: { token: "tok/with+chars", resumeOnly: true },
    });

    const [url] = vi.mocked(globalThis.WebSocket).mock.calls[0] as [string];
    const params = new URL(url).searchParams;
    expect(params.get("is_persistent")).toBe("true");
    expect(params.get("persistent_session_token")).toBe("tok/with+chars");
    expect(params.get("resume_only")).toBe("true");
  });

  it("sends the environment on the initiation message", async () => {
    await createConnection({
      agentId: "test-agent",
      connectionType: "websocket",
      environment: "staging",
    });

    const [url] = vi.mocked(globalThis.WebSocket).mock.calls[0] as [string];
    expect(new URL(url).searchParams.get("environment")).toBe("staging");
    const initiation = JSON.parse(mockSocket.send.mock.calls[0][0]);
    expect(initiation).toMatchObject({
      type: "conversation_initiation_client_data",
      environment: "staging",
    });
  });

  it("sends is_persistent without a token for a new persistent session", async () => {
    await createConnection({
      agentId: "test-agent",
      connectionType: "websocket",
      persistentSession: true,
    });

    const [url] = vi.mocked(globalThis.WebSocket).mock.calls[0] as [string];
    const params = new URL(url).searchParams;
    expect(params.get("is_persistent")).toBe("true");
    expect(params.has("persistent_session_token")).toBe(false);
    expect(params.has("resume_only")).toBe(false);
  });

  it("re-emits the initiation metadata to message subscribers", async () => {
    const connection = await createConnection();

    const onMessage = vi.fn();
    connection.onMessage(onMessage);
    await new Promise(resolve => queueMicrotask(() => resolve(undefined)));

    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onMessage.mock.calls[0][0]).toEqual({
      type: "conversation_initiation_metadata",
      conversation_initiation_metadata_event: defaultMetadata,
    });
  });

  describe("disconnection context", () => {
    it("emits agent disconnect with context on normal close (code 1000)", async () => {
      const connection = await createConnection();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      emit("close", { type: "close", code: 1000, reason: "" });

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "agent",
        context: { type: "close", code: 1000, reason: undefined },
        closeCode: 1000,
        closeReason: undefined,
      });
    });

    it("emits error disconnect with context on abnormal close", async () => {
      const connection = await createConnection();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      emit("close", { type: "close", code: 1006, reason: "Connection lost" });

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "error",
        message: "Connection lost",
        context: { type: "close", code: 1006, reason: "Connection lost" },
        closeCode: 1006,
        closeReason: "Connection lost",
      });
    });

    it("emits error disconnect with default message when close has no reason", async () => {
      const connection = await createConnection();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      emit("close", { type: "close", code: 1006, reason: "" });

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "error",
        message: "The connection was closed by the server.",
        context: { type: "close", code: 1006, reason: undefined },
        closeCode: 1006,
        closeReason: undefined,
      });
    });

    it("emits error disconnect with context on socket error (no close event)", async () => {
      vi.useFakeTimers();
      const connection = await createConnection();
      const onDisconnect = vi.fn();
      connection.onDisconnect(onDisconnect);

      emit("error", { type: "error" });
      vi.runAllTimers();

      expect(onDisconnect).toHaveBeenCalledWith({
        reason: "error",
        message: "The connection was closed due to a socket error.",
        context: { type: "error" },
      });

      vi.useRealTimers();
    });
  });

  it("buffers audio events until a listener is attached", async () => {
    const connection = await createConnection();
    const listener = vi.fn();

    emit("message", {
      data: JSON.stringify({
        type: "audio",
        audio_event: {
          audio_base_64: "dGVzdA==",
          event_id: 1,
        },
      }),
    });

    expect(listener).not.toHaveBeenCalled();

    connection.addListener(listener);

    expect(listener).toHaveBeenCalledWith({
      audio_base_64: "dGVzdA==",
    });
  });

  it("clears buffered audio when the connection closes", async () => {
    const connection = await createConnection();
    const listener = vi.fn();

    emit("message", {
      data: JSON.stringify({
        type: "audio",
        audio_event: {
          audio_base_64: "dGVzdA==",
          event_id: 1,
        },
      }),
    });

    connection.close();
    connection.addListener(listener);

    expect(listener).not.toHaveBeenCalled();
  });

  describe("audio after an interruption", () => {
    const send = (message: object) =>
      emit("message", { data: JSON.stringify(message) });
    const sendAudio = (event_id?: number) =>
      send({
        type: "audio",
        audio_event: { audio_base_64: `chunk-${event_id}`, event_id },
      });
    const sendInterruption = (event_id: number) =>
      send({ type: "interruption", interruption_event: { event_id } });
    const sendSpeaker = (event_id: number, voice_id: string) =>
      send({
        type: "agent_speaker",
        agent_speaker_event: { event_id, voice_id },
      });

    async function createListeningConnection() {
      const connection = await createConnection();
      const chunks: string[] = [];
      connection.addListener(event => chunks.push(event.audio_base_64));
      return { connection, chunks };
    }

    it("drops only chunks older than the interruption", async () => {
      const { chunks } = await createListeningConnection();

      sendAudio(3);
      sendInterruption(5);
      sendAudio(4);
      sendAudio(5);
      sendAudio(6);

      expect(chunks).toEqual(["chunk-3", "chunk-5", "chunk-6"]);
    });

    it("compares against the latest of several interruptions", async () => {
      const { chunks } = await createListeningConnection();

      sendInterruption(5);
      sendAudio(6);
      sendInterruption(8);
      sendAudio(6);
      sendAudio(8);

      expect(chunks).toEqual(["chunk-6", "chunk-8"]);
    });

    it("keeps chunks that arrive without an event id", async () => {
      const { chunks } = await createListeningConnection();

      sendInterruption(5);
      sendAudio();

      expect(chunks).toEqual(["chunk-undefined"]);
    });

    it("drops chunks buffered before the interruption", async () => {
      const connection = await createConnection();
      const listener = vi.fn();

      sendAudio(3);
      sendInterruption(5);
      sendAudio(4);
      sendAudio(5);
      connection.addListener(listener);

      expect(listener.mock.calls).toEqual([[{ audio_base_64: "chunk-5" }]]);
    });

    it("still reports dropped chunks to message subscribers", async () => {
      const { connection, chunks } = await createListeningConnection();
      const onMessage = vi.fn();
      connection.onMessage(onMessage);

      sendInterruption(5);
      sendAudio(3);

      expect(chunks).toEqual([]);
      expect(onMessage).toHaveBeenCalledWith({
        type: "audio",
        audio_event: { audio_base_64: "chunk-3", event_id: 3 },
      });
    });

    it("does not tag the next response with the speaker of a dropped chunk", async () => {
      const connection = await createConnection();
      const listener = vi.fn();
      connection.addListener(listener);

      sendInterruption(5);
      sendSpeaker(3, "narrator");
      sendAudio(3);
      sendAudio(5);

      expect(listener).toHaveBeenLastCalledWith({ audio_base_64: "chunk-5" });
    });

    it("starts a new connection without the previous interruption", async () => {
      await createListeningConnection();
      sendInterruption(5);

      listeners.clear();
      const { chunks } = await createListeningConnection();
      sendAudio(1);

      expect(chunks).toEqual(["chunk-1"]);
    });
  });

  it("properly reports sent messages", async () => {
    const connection = await createConnection();
    const listener = vi.fn();
    const message: PongEvent = {
      type: "pong",
      event_id: 1,
    };

    connection.onOutgoingMessage(listener);
    connection.sendMessage(message);
    connection.close();

    expect(listener).toHaveBeenCalledWith(message);
  });
});
