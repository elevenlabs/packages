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

class TestVoiceConversation extends VoiceConversation {
  public static create(
    options: PartialOptions,
    playbackEventTarget: PlaybackEventTarget | null
  ) {
    let receive: (event: IncomingSocketEvent) => void = () => {};
    const connection = {
      conversationId: "test-conversation-id",
      onMessage: (listener: typeof receive) => (receive = listener),
      onOutgoingMessage: () => {},
      onDisconnect: () => {},
      onModeChange: () => {},
      close: () => {},
      sendMessage: () => {},
    } as unknown as BaseConnection;
    new TestVoiceConversation(
      VoiceConversation.getFullOptions(options),
      connection,
      {} as InputController,
      {} as OutputController,
      playbackEventTarget,
      async () => {}
    );
    return (event: IncomingSocketEvent) => receive(event);
  }

  public static withTeardown(cleanUp: () => Promise<void>) {
    const connection = {
      conversationId: "test-conversation-id",
      onMessage: () => {},
      onOutgoingMessage: () => {},
      onDisconnect: () => {},
      onModeChange: () => {},
      close: vi.fn(),
    } as unknown as BaseConnection;
    const input = { close: vi.fn(async () => {}) };
    const output = { close: vi.fn(async () => {}) };
    const conversation = new TestVoiceConversation(
      VoiceConversation.getFullOptions({ agentId: "test-agent-id" }),
      connection,
      input as unknown as InputController,
      output as unknown as OutputController,
      null,
      cleanUp
    );
    return { conversation, connection, input, output };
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
