import React from "react";
import { it, expect, describe, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  Conversation,
  type Callbacks,
  type ConversationLifecycleOptions,
} from "@elevenlabs/client";
import { useConversation } from "./useConversation.js";
import { ConversationProvider } from "./ConversationProvider.js";

vi.mock("@elevenlabs/client", async importOriginal => {
  const actual = await importOriginal<typeof import("@elevenlabs/client")>();
  return { ...actual, Conversation: { startSession: vi.fn() } };
});

const createMockConversation = (id = "test-id") =>
  ({
    getId: vi.fn().mockReturnValue(id),
    isOpen: vi.fn().mockReturnValue(true),
    endSession: vi.fn().mockResolvedValue(undefined),
    setMicMuted: vi.fn(),
    setVolume: vi.fn(),
    sendFeedback: vi.fn(),
    sendUserMessage: vi.fn(),
    sendContextualUpdate: vi.fn(),
    sendUserActivity: vi.fn(),
    sendMCPToolApprovalResult: vi.fn(),
    getInputByteFrequencyData: vi.fn(),
    getOutputByteFrequencyData: vi.fn(),
    getInputVolume: vi.fn().mockReturnValue(0),
    getOutputVolume: vi.fn().mockReturnValue(0),
  }) as unknown as Conversation;

function createWrapper(props: Record<string, unknown> = {}) {
  return function Wrapper({ children }: React.PropsWithChildren) {
    return (
      <ConversationProvider {...props}>{children}</ConversationProvider>
    );
  };
}

type MockStartSessionOptions = Partial<Callbacks & ConversationLifecycleOptions> &
  Record<string, unknown>;

function driveConnectedSessionLifecycle(
  options: MockStartSessionOptions,
  conversation: Conversation
) {
  options.onConversationCreated?.(conversation);
  options.onStatusChange?.({ status: "connected" });
  options.onConnect?.({ conversationId: conversation.getId() });
}

function mockStartSessionWithLifecycle(conversation = createMockConversation()) {
  vi.mocked(Conversation.startSession).mockImplementation(async options => {
    driveConnectedSessionLifecycle(
      options as MockStartSessionOptions,
      conversation
    );
    return conversation;
  });
  return conversation;
}

describe("useConversation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws when used outside a ConversationProvider", () => {
    expect(() => {
      renderHook(() => useConversation());
    }).toThrow("ConversationProvider");
  });

  it("returns initial state", () => {
    const { result } = renderHook(() => useConversation(), {
      wrapper: createWrapper(),
    });

    expect(result.current.status).toBe("disconnected");
    expect(result.current.isMuted).toBe(false);
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.isListening).toBe(true);
    expect(result.current.canSendFeedback).toBe(false);
    expect(typeof result.current.startSession).toBe("function");
    expect(typeof result.current.endSession).toBe("function");
  });

  it("cancels session when endSession is called during connection", async () => {
    const mockConversation = createMockConversation();
    const { promise, resolve: resolveStartSession } =
      Promise.withResolvers<typeof mockConversation>();
    vi.mocked(Conversation.startSession).mockReturnValue(promise);

    const { result } = renderHook(() => useConversation(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    act(() => {
      result.current.endSession();
    });

    await act(async () => {
      resolveStartSession(mockConversation);
    });

    expect(mockConversation.endSession).toHaveBeenCalled();
  });

  it("allows new connection after cancelled session", async () => {
    const mockConversation1 = createMockConversation("first-id");
    const mockConversation2 = createMockConversation("second-id");

    const { promise: firstPromise, resolve: resolveFirst } =
      Promise.withResolvers<typeof mockConversation1>();
    vi.mocked(Conversation.startSession).mockReturnValue(firstPromise);

    const { result } = renderHook(() => useConversation(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    act(() => {
      result.current.endSession();
    });

    await act(async () => {
      resolveFirst(mockConversation1);
    });

    expect(mockConversation1.endSession).toHaveBeenCalled();

    vi.mocked(Conversation.startSession).mockResolvedValue(mockConversation2);

    await act(async () => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    expect(Conversation.startSession).toHaveBeenCalledTimes(2);
  });

  it("syncs controlled micMuted prop", async () => {
    const mockConversation = createMockConversation();
    vi.mocked(Conversation.startSession).mockResolvedValue(mockConversation);

    const { result, rerender } = renderHook(
      ({ micMuted }: { micMuted?: boolean }) =>
        useConversation({ micMuted }),
      { wrapper: createWrapper(), initialProps: {} },
    );

    await act(async () => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    expect(result.current.isMuted).toBe(false);

    rerender({ micMuted: true });

    expect(result.current.isMuted).toBe(true);
  });

  it("applies micMuted set before startSession once connected", async () => {
    const mockConversation = createMockConversation();
    vi.mocked(Conversation.startSession).mockResolvedValue(mockConversation);

    const { result } = renderHook(
      () => useConversation({ micMuted: true }),
      { wrapper: createWrapper() },
    );

    expect(result.current.isMuted).toBe(true);

    await act(async () => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    expect(result.current.isMuted).toBe(true);
    expect(mockConversation.setMicMuted).toHaveBeenCalledWith(true);
  });

  it("does not apply volume or micMuted to a text conversation", async () => {
    const textConversation = Object.assign(createMockConversation(), {
      type: "text",
      setMicMuted: vi.fn(() => {
        throw new Error("setMicMuted is not supported in text conversations");
      }),
      setVolume: vi.fn(() => {
        throw new Error("setVolume is not supported in text conversations");
      }),
    });
    vi.mocked(Conversation.startSession).mockResolvedValue(textConversation);

    const { result } = renderHook(
      () => useConversation({ volume: 0.5, micMuted: true }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    expect(textConversation.setVolume).not.toHaveBeenCalled();
    expect(textConversation.setMicMuted).not.toHaveBeenCalled();
    expect(result.current.isMuted).toBe(true);
  });

  it("registers hook callbacks so they are invoked during a session", async () => {
    const onConnect = vi.fn();
    const onError = vi.fn();
    mockStartSessionWithLifecycle();

    const { result } = renderHook(
      () => useConversation({ onConnect, onError }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    // onConnect is forwarded through the provider-owned wrapper.
    expect(onConnect).toHaveBeenCalledWith({ conversationId: "test-id" });

    // onError is still passed through to the SDK — invoke it manually
    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    opts.onError!("something went wrong", { type: "unknown" });
    expect(onError).toHaveBeenCalledWith("something went wrong", { type: "unknown" });
  });

  it("forwards knowledge_base overrides and initiation options to the SDK", async () => {
    mockStartSessionWithLifecycle();
    const overrides = {
      agent: {
        prompt: {
          knowledge_base: [
            { type: "file" as const, name: "Handbook", id: "kb_1" },
          ],
        },
      },
      turn: { noisyEnvironmentMessage: "It's a bit loud." },
    };

    const { result } = renderHook(() => useConversation(), {
      wrapper: createWrapper({ overrides }),
    });

    await act(async () => {
      result.current.startSession({
        signedUrl: "wss://test.example.com",
        branchId: "branch_1",
        procedureIds: [],
      });
    });

    expect(Conversation.startSession).toHaveBeenCalledWith(
      expect.objectContaining({
        overrides,
        branchId: "branch_1",
        procedureIds: [],
      })
    );
  });

  it("composes hook callbacks with provider callbacks", async () => {
    const providerOnConnect = vi.fn();
    const hookOnConnect = vi.fn();
    mockStartSessionWithLifecycle();

    const { result } = renderHook(
      () => useConversation({ onConnect: hookOnConnect }),
      { wrapper: createWrapper({ onConnect: providerOnConnect }) },
    );

    await act(async () => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    // onConnect is forwarded through the provider-owned wrapper.
    expect(providerOnConnect).toHaveBeenCalledWith({ conversationId: "test-id" });
    expect(hookOnConnect).toHaveBeenCalledWith({ conversationId: "test-id" });
  });

  it("composes hook, provider, and startSession callbacks together", async () => {
    const calls: string[] = [];
    mockStartSessionWithLifecycle();

    const { result } = renderHook(
      () => useConversation({ onConnect: () => calls.push("hook") }),
      { wrapper: createWrapper({ onConnect: () => calls.push("provider") }) },
    );

    await act(async () => {
      result.current.startSession({
        signedUrl: "wss://test.example.com",
        onConnect: () => calls.push("startSession"),
      });
    });

    // onConnect is forwarded through the provider-owned wrapper.
    expect(calls).toContain("provider");
    expect(calls).toContain("hook");
    expect(calls).toContain("startSession");
  });

  it("always invokes the latest hook callback (no stale closures)", async () => {
    const calls: string[] = [];
    const mockConversation = createMockConversation();

    // Use a deferred promise so we can rerender before resolving
    const { promise, resolve: resolveStartSession } =
      Promise.withResolvers<typeof mockConversation>();
    vi.mocked(Conversation.startSession).mockReturnValue(promise);

    const { result, rerender } = renderHook(
      ({ cb }: { cb: () => void }) => useConversation({ onConnect: cb }),
      {
        wrapper: createWrapper(),
        initialProps: { cb: () => calls.push("first") },
      },
    );

    act(() => {
      result.current.startSession({ signedUrl: "wss://test.example.com" });
    });

    // Update the callback before the session resolves
    rerender({ cb: () => calls.push("second") });

    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    act(() => {
      driveConnectedSessionLifecycle(
        opts as MockStartSessionOptions,
        mockConversation
      );
    });

    await act(async () => {
      resolveStartSession(mockConversation);
    });

    // Should invoke the latest callback, not the stale one
    expect(calls).toEqual(["second"]);
  });

  it("forwards non-callback hook options as defaults to startSession", async () => {
    const mockConversation = createMockConversation();
    vi.mocked(Conversation.startSession).mockResolvedValue(mockConversation);

    const { result } = renderHook(
      () => useConversation({ agentId: "hook-agent-id" }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession();
    });

    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    expect(opts.agentId).toBe("hook-agent-id");
  });

  it("startSession options override hook options", async () => {
    const mockConversation = createMockConversation();
    vi.mocked(Conversation.startSession).mockResolvedValue(mockConversation);

    const { result } = renderHook(
      () => useConversation({ agentId: "hook-agent-id" }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession({ agentId: "session-agent-id" });
    });

    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    expect(opts.agentId).toBe("session-agent-id");
  });

  it("does not forward callback hook options as session config", async () => {
    const onConnect = vi.fn();
    const mockConversation = createMockConversation();
    vi.mocked(Conversation.startSession).mockResolvedValue(mockConversation);

    const { result } = renderHook(
      () => useConversation({ agentId: "hook-agent-id", onConnect }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession();
    });

    // agentId should be forwarded, and the provider should wrap onConnect while
    // still registering the hook callback via useRegisterCallbacks.
    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    expect(opts.agentId).toBe("hook-agent-id");
    expect(typeof opts.onConnect).toBe("function");
    expect(opts.onConnect).not.toBe(onConnect);
    expect(
      typeof (opts as MockStartSessionOptions).onConversationCreated
    ).toBe("function");
  });

  it("forwards context_usage events to a hook-level onContextUsage", async () => {
    const onContextUsage = vi.fn();
    mockStartSessionWithLifecycle();

    const { result } = renderHook(
      () => useConversation({ agentId: "hook-agent-id", onContextUsage }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession();
    });

    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    const usage = {
      event_id: 12,
      model: "gemini-2.0-flash-001",
      context_tokens: 4321,
      context_limit_tokens: 1048576,
    };
    (opts as MockStartSessionOptions).onContextUsage?.(usage);

    expect(onContextUsage).toHaveBeenCalledWith(usage);
  });

  it("forwards response metadata to a hook-level onAgentResponseMetadata", async () => {
    const onAgentResponseMetadata = vi.fn();
    mockStartSessionWithLifecycle();

    const { result } = renderHook(
      () =>
        useConversation({ agentId: "hook-agent-id", onAgentResponseMetadata }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession();
    });

    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    const metadata = { metadata: { intent: "booking" }, event_id: 4 };
    (opts as MockStartSessionOptions).onAgentResponseMetadata?.(metadata);

    expect(onAgentResponseMetadata).toHaveBeenCalledWith(metadata);
  });

  it("forwards speaker changes to a hook-level onAgentSpeakerChange", async () => {
    const onAgentSpeakerChange = vi.fn();
    mockStartSessionWithLifecycle();

    const { result } = renderHook(
      () => useConversation({ agentId: "hook-agent-id", onAgentSpeakerChange }),
      { wrapper: createWrapper() },
    );

    await act(async () => {
      result.current.startSession();
    });

    const [[opts]] = vi.mocked(Conversation.startSession).mock.calls;
    (opts as MockStartSessionOptions).onAgentSpeakerChange?.("narrator");

    expect(onAgentSpeakerChange).toHaveBeenCalledWith("narrator");
  });
});
