import { describe, it, expect, vi } from "vitest";

import { VoiceConversation } from "./VoiceConversation.js";
import type { PartialOptions } from "./BaseConversation.js";
import type { BaseConnection } from "./utils/BaseConnection.js";
import type { InputController } from "./InputController.js";
import type {
  OutputController,
  PlaybackEventTarget,
} from "./OutputController.js";
import type { IncomingSocketEvent } from "./utils/events.js";
import { ModeEmitter } from "./ModeEventTarget.js";

class TestVoiceConversation extends VoiceConversation {
  public static create(
    options: PartialOptions,
    playbackEventTarget: PlaybackEventTarget | null,
    modeEventTarget = new ModeEmitter()
  ) {
    let receive: (event: IncomingSocketEvent) => void = () => {};
    const connection = {
      conversationId: "test-conversation-id",
      onMessage: (listener: typeof receive) => (receive = listener),
      onOutgoingMessage: () => {},
      onDisconnect: () => {},
      close: () => {},
      sendMessage: () => {},
    } as unknown as BaseConnection;
    new TestVoiceConversation(
      VoiceConversation.getFullOptions(options),
      connection,
      {} as InputController,
      {} as OutputController,
      playbackEventTarget,
      modeEventTarget,
      async () => {}
    );
    return (event: IncomingSocketEvent) => receive(event);
  }

  public static withTeardown(
    cleanUp: () => Promise<void>,
    options: PartialOptions = { agentId: "test-agent-id" }
  ) {
    const connection = {
      conversationId: "test-conversation-id",
      onMessage: () => {},
      onOutgoingMessage: () => {},
      onDisconnect: () => {},
      close: vi.fn(),
    } as unknown as BaseConnection;
    const input = { close: vi.fn(async () => {}) };
    const output = { close: vi.fn(async () => {}) };
    const modeEvents = new ModeEmitter();
    const conversation = new TestVoiceConversation(
      VoiceConversation.getFullOptions(options),
      connection,
      input as unknown as InputController,
      output as unknown as OutputController,
      null,
      modeEvents,
      cleanUp
    );
    return { conversation, connection, input, output, modeEvents };
  }
}

const speaker = (voiceId: string, eventId: number) => ({
  type: "agent_speaker" as const,
  agent_speaker_event: { voice_id: voiceId, event_id: eventId },
});

describe("VoiceConversation agent speaker", () => {
  it("reports a changed speaker on arrival without playback events, as on WebRTC", () => {
    const onAgentSpeakerChange = vi.fn();
    const receive = TestVoiceConversation.create(
      { agentId: "test-agent-id", onAgentSpeakerChange },
      null
    );

    receive(speaker("narrator", 1));
    receive(speaker("narrator", 2));
    receive(speaker("primary", 3));

    expect(onAgentSpeakerChange.mock.calls).toEqual([
      ["narrator"],
      ["primary"],
    ]);
  });

  it("leaves the speaker to playback when there are playback events", () => {
    const onAgentSpeakerChange = vi.fn();
    const receive = TestVoiceConversation.create(
      { agentId: "test-agent-id", onAgentSpeakerChange },
      { addListener: () => {}, removeListener: () => {} }
    );

    receive(speaker("narrator", 1));

    expect(onAgentSpeakerChange).not.toHaveBeenCalled();
  });
});

describe("VoiceConversation end session", () => {
  it("still closes the connection, input and output when platform cleanup rejects", async () => {
    const failure = new Error("Session deactivation failed");
    const { conversation, connection, input, output } =
      TestVoiceConversation.withTeardown(() => Promise.reject(failure));

    await expect(conversation.endSession()).rejects.toBe(failure);

    expect(connection.close).toHaveBeenCalledOnce();
    expect(input.close).toHaveBeenCalledOnce();
    expect(output.close).toHaveBeenCalledOnce();
    expect(conversation.isOpen()).toBe(false);
  });

  it("closes the output even when closing the input rejects", async () => {
    const { conversation, input, output } = TestVoiceConversation.withTeardown(
      async () => {}
    );
    input.close.mockRejectedValueOnce(new Error("input close failed"));

    await expect(conversation.endSession()).rejects.toThrow(
      "input close failed"
    );

    expect(output.close).toHaveBeenCalledOnce();
  });
});

describe("VoiceConversation mode", () => {
  const playbackEventTarget = {
    addListener: () => {},
    removeListener: () => {},
  };

  it.each([
    ["without playback events, as on WebRTC", null],
    ["with playback events, as on WebSocket", playbackEventTarget],
  ])("follows the mode events %s", (_name, playback) => {
    const onModeChange = vi.fn();
    const modeEvents = new ModeEmitter();
    TestVoiceConversation.create(
      { agentId: "test-agent-id", onModeChange },
      playback,
      modeEvents
    );

    modeEvents.emit("speaking");
    modeEvents.emit("speaking");
    modeEvents.emit("listening");

    expect(onModeChange.mock.calls).toEqual([
      [{ mode: "speaking" }],
      [{ mode: "listening" }],
    ]);
  });

  it("does not take the mode from playback events itself", () => {
    const onModeChange = vi.fn();
    const listeners = new Set<
      Parameters<PlaybackEventTarget["addListener"]>[0]
    >();
    TestVoiceConversation.create(
      { agentId: "test-agent-id", onModeChange },
      {
        addListener: listener => listeners.add(listener),
        removeListener: listener => listeners.delete(listener),
      }
    );

    for (const listener of listeners) {
      listener({ data: { type: "process", finished: false } } as MessageEvent);
    }

    expect(onModeChange).not.toHaveBeenCalled();
  });

  it("stops following the mode events once the session has ended", async () => {
    const onModeChange = vi.fn();
    const { conversation, modeEvents } = TestVoiceConversation.withTeardown(
      async () => {},
      { agentId: "test-agent-id", onModeChange }
    );

    await conversation.endSession();
    modeEvents.emit("speaking");

    expect(onModeChange).not.toHaveBeenCalled();
  });
});
