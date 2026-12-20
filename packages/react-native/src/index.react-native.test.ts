import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";

vi.mock("livekit-client", () => ({
  Room: vi.fn(),
  RoomEvent: {},
  Track: { Kind: { Audio: "audio" }, Source: { Microphone: "microphone" } },
  ConnectionState: {},
  DisconnectReason: {},
  createLocalAudioTrack: vi.fn(),
}));

const mockAudioSessionCalls: string[] = [];
const mockCreateConnection = vi.fn();
const mockStopAudioSession = vi.fn(async () => {});

vi.mock(
  "@livekit/react-native",
  () => {
    const record = (name: string) => async () =>
      void mockAudioSessionCalls.push(name);
    return {
      registerGlobals: () => mockAudioSessionCalls.push("registerGlobals"),
      AndroidAudioTypePresets: { communication: {} },
      AudioSession: {
        configureAudio: record("configureAudio"),
        startAudioSession: record("startAudioSession"),
        stopAudioSession: async () => {
          mockAudioSessionCalls.push("stopAudioSession");
          await mockStopAudioSession();
        },
      },
    };
  },
  { virtual: true }
);

vi.mock(
  "@elevenlabs/client/internal",
  async () => {
    const { setSetupStrategy, setupWebRTCSession } =
      await import("../../client/src/platform/VoiceSessionSetup.js");
    return {
      setSetupStrategy,
      setupWebRTCSession,
      createConnection: mockCreateConnection,
    };
  },
  { virtual: true }
);

vi.mock("./nativeVolume.js", () => ({
  attachNativeVolume: (result: unknown) => result,
}));

vi.mock("./index.js", () => ({}));

import { VoiceConversation } from "../../client/src/VoiceConversation.js";
import { ensureSetupStrategy } from "../../client/src/platform/VoiceSessionSetup.js";
import { WebRTCConnection } from "../../client/src/utils/WebRTCConnection.js";

beforeAll(async () => {
  await import("./index.react-native.js");
});

beforeEach(() => {
  mockAudioSessionCalls.length = 0;
  mockCreateConnection.mockReset();
  mockStopAudioSession.mockReset();
});

function startSession(statuses: string[]) {
  return VoiceConversation.startSession({
    agentId: "agent_x",
    connectionType: "webrtc",
    onStatusChange: ({ status }: { status: string }) => statuses.push(status),
  } as never);
}

describe("reactNativeSessionSetup start failure", () => {
  it("stops the native audio session when createConnection rejects", async () => {
    const error = new Error("token fetch failed");
    mockCreateConnection.mockRejectedValue(error);

    const statuses: string[] = [];
    await expect(startSession(statuses)).rejects.toBe(error);

    expect(statuses).toEqual(["connecting", "disconnected"]);
    expect(mockAudioSessionCalls).toEqual([
      "configureAudio",
      "startAudioSession",
      "stopAudioSession",
    ]);
  });

  it("closes the connection and stops the audio session when setup throws after the connection opened", async () => {
    const close = vi.fn();
    mockCreateConnection.mockResolvedValue({ close });

    const statuses: string[] = [];
    await expect(startSession(statuses)).rejects.toThrow(
      /requires a WebRTCConnection/
    );

    expect(statuses).toEqual(["connecting", "disconnected"]);
    expect(close).toHaveBeenCalled();
    expect(mockAudioSessionCalls).toContain("stopAudioSession");
  });

  it("does not stop the audio session on a successful start, only on detach", async () => {
    const connection = Object.create(WebRTCConnection.prototype, {
      input: { value: {} },
      output: { value: {} },
    });
    mockCreateConnection.mockResolvedValue(connection);

    const result = await ensureSetupStrategy()({
      agentId: "agent_x",
      connectionType: "webrtc",
    } as never);

    expect(mockAudioSessionCalls).not.toContain("stopAudioSession");
    await result.detach();
    expect(mockAudioSessionCalls).toContain("stopAudioSession");
  });
});

describe("reactNativeSessionSetup end session", () => {
  it("closes the WebRTC connection, input and output when stopAudioSession rejects", async () => {
    const failure = new Error("Session deactivation failed");
    mockStopAudioSession.mockRejectedValue(failure);
    const close = vi.fn();
    const input = { close: vi.fn(async () => {}) };
    const output = { close: vi.fn(async () => {}) };
    const connection = Object.create(WebRTCConnection.prototype, {
      conversationId: { value: "conv_x" },
      input: { value: input },
      output: { value: output },
      onMessage: { value: () => {} },
      onDisconnect: { value: () => {} },
      onModeChange: { value: () => {} },
      onOutgoingMessage: { value: () => {} },
      close: { value: close },
    });
    mockCreateConnection.mockResolvedValue(connection);

    const statuses: string[] = [];
    const conversation = await startSession(statuses);
    await expect(conversation.endSession()).rejects.toBe(failure);

    expect(mockAudioSessionCalls).toContain("stopAudioSession");
    expect(close).toHaveBeenCalledOnce();
    expect(input.close).toHaveBeenCalledOnce();
    expect(output.close).toHaveBeenCalledOnce();
    expect(statuses.at(-1)).toBe("disconnected");
  });
});
