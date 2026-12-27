import {
  it,
  expect,
  describe,
  vi,
  beforeAll,
  afterEach,
  afterAll,
} from "vitest";
import { Client, Server } from "mock-socket";
import chunk from "./__tests__/chunk.js";
import { Mode, Status, Conversation } from "./platform/web/index.js";
import { MediaDeviceInput } from "./platform/web/input.js";
import { createConnection } from "./utils/ConnectionFactory.js";
import type { SessionConfig } from "./utils/BaseConnection.js";
import type { Callbacks } from "./types.js";
import { PACKAGE_VERSION } from "./version.js";

const CONVERSATION_ID = "TEST_CONVERSATION_ID";
const OUTPUT_AUDIO_FORMAT = "pcm_16000";
const AGENT_RESPONSE = "Hello, how can I help you?";
const AGENT_RESPONSE_EVENT_ID = 12345;
const USER_TRANSCRIPT = "Hi, I need help.";
const USER_TRANSCRIPT_EVENT_ID = 23456;
const STREAM_EVENT_ID = 34567;
const CLIENT_TOOL_HANDLER = "CLIENT_TOOL_HANDLER";
const CLIENT_TOOL_CALL_ID = "CLIENT_TOOL_CALL_ID";
const CLIENT_TOOL_PARAMETERS = { some: "param" };
const CUSTOM_PROMPT = "CUSTOM_PROMPT";
const CUSTOM_LLM = "gpt-4o-mini";
const CUSTOM_LLM_EXTRA_BODY = "CUSTOM_LLM_EXTRA_BODY";
const TEST_USER_ID = "test-user-123";
const AGENT_CHAT_RESPONSE_CHUNK_1 = "Hello";
const AGENT_CHAT_RESPONSE_CHUNK_2 = ", how";
const AGENT_CHAT_RESPONSE_CHUNK_3 = " can I help?";

const ConversationTypes = ["voice", "text"] as const;

describe("Conversation", () => {
  it.each(ConversationTypes)(
    "invokes respective callbacks (%s)",
    async conversationType => {
      const server = new Server(
        `wss://api.elevenlabs.io/${conversationType}/1`
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => {
          resolve(socket);
        });
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onConnect = vi.fn();
      const onDisconnect = vi.fn();
      const onMessage = vi.fn();
      const onUnhandledClientToolCall = vi.fn();
      const onGuardrailTriggered = vi.fn();
      const clientToolHandler = vi.fn();
      let status: Status | null = null;
      let mode: Mode | null = null;

      const conversationPromise = Conversation.startSession({
        signedUrl: `wss://api.elevenlabs.io/${conversationType}/1`,
        userId: TEST_USER_ID,
        overrides: {
          agent: {
            prompt: {
              prompt: CUSTOM_PROMPT,
              llm: CUSTOM_LLM,
            },
          },
        },
        customLlmExtraBody: CUSTOM_LLM_EXTRA_BODY,
        clientTools: {
          [CLIENT_TOOL_HANDLER]: clientToolHandler,
        },
        onConnect,
        onDisconnect,
        onMessage,
        onModeChange: value => {
          mode = value.mode;
        },
        onStatusChange: value => {
          status = value.status;
        },
        onUnhandledClientToolCall,
        onGuardrailTriggered,
        connectionDelay: { default: 0 },
        textOnly: conversationType === "text",
      });
      const client = await clientPromise;

      const onMessageSend = vi.fn();
      client.on("message", onMessageSend);

      // Start session
      client.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
          },
        })
      );

      const conversation = await conversationPromise;
      expect(conversation.getId()).toEqual(CONVERSATION_ID);
      expect(status).toEqual("connected");
      expect(onConnect).toHaveBeenCalledTimes(1);
      expect(onConnect).toHaveBeenCalledWith({
        conversationId: CONVERSATION_ID,
      });

      if (conversation.type === "voice") {
        // Test device switching functionality - use existing device instead of non-existent one
        try {
          // Test input device change without specifying a device ID (uses default)
          await conversation.changeInputDevice({
            sampleRate: 16000,
            format: "pcm",
            preferHeadphonesForIosDevices: true,
            // Specifying a device ID that doesn't exist will cause a timeout in Chromium
          });

          // Success - the device change completed without throwing
        } catch (error) {
          // If device change fails completely, skip the test but don't fail
          console.warn(
            "Input device change failed in test environment:",
            error
          );
        }

        try {
          // Test output device change without specifying a device ID (uses default)
          await conversation.changeOutputDevice({
            sampleRate: 16000,
            format: "pcm",
            // Specifying a device ID that doesn't exist will cause a timeout in Chromium
          });

          // Success - the device change completed without throwing
        } catch (error) {
          // If device change fails completely, skip the test but don't fail
          console.warn(
            "Output device change failed in test environment:",
            error
          );
        }
      }

      await sleep(100);

      expect(onMessageSend).toHaveBeenCalledWith(
        JSON.stringify({
          type: "conversation_initiation_client_data",
          conversation_config_override: {
            agent: { prompt: { prompt: CUSTOM_PROMPT, llm: CUSTOM_LLM } },
            tts: {},
            conversation: {
              text_only: conversationType === "text",
            },
          },
          custom_llm_extra_body: CUSTOM_LLM_EXTRA_BODY,
          user_id: TEST_USER_ID,
          source_info: {
            source: "js_sdk",
            version: PACKAGE_VERSION,
          },
        })
      );

      if (conversationType === "voice") {
        // Audio
        client.send(
          JSON.stringify({
            type: "audio",
            audio_event: {
              audio_base_64: chunk,
              event_id: Date.now(),
            },
          })
        );
        expect(mode).toEqual("speaking");
      }
      await sleep(100);

      // Agent response
      client.send(
        JSON.stringify({
          type: "agent_response",
          agent_response_event: {
            agent_response: AGENT_RESPONSE,
            event_id: AGENT_RESPONSE_EVENT_ID,
            response_id: "agent-response-1",
          },
        })
      );
      expect(onMessage).toHaveBeenCalledWith({
        source: "ai",
        role: "agent",
        message: AGENT_RESPONSE,
        event_id: AGENT_RESPONSE_EVENT_ID,
        response_id: "agent-response-1",
      });

      // User transcription
      client.send(
        JSON.stringify({
          type: "user_transcript",
          user_transcription_event: {
            user_transcript: USER_TRANSCRIPT,
            event_id: USER_TRANSCRIPT_EVENT_ID,
          },
        })
      );
      expect(onMessage).toHaveBeenCalledWith({
        source: "user",
        role: "user",
        message: USER_TRANSCRIPT,
        event_id: USER_TRANSCRIPT_EVENT_ID,
      });

      // Client tools
      client.send(
        JSON.stringify({
          type: "client_tool_call",
          client_tool_call: {
            tool_name: CLIENT_TOOL_HANDLER,
            tool_call_id: CLIENT_TOOL_CALL_ID,
            parameters: CLIENT_TOOL_PARAMETERS,
            expects_response: true,
          },
        })
      );
      expect(clientToolHandler).toHaveBeenCalledWith(CLIENT_TOOL_PARAMETERS);

      client.send(
        JSON.stringify({
          type: "client_tool_call",
          client_tool_call: {
            tool_name: "UNHANDLED_TOOL_CALL",
            tool_call_id: CLIENT_TOOL_CALL_ID,
            parameters: CLIENT_TOOL_PARAMETERS,
            expects_response: true,
          },
        })
      );
      expect(onUnhandledClientToolCall).toHaveBeenCalledWith({
        tool_name: "UNHANDLED_TOOL_CALL",
        tool_call_id: CLIENT_TOOL_CALL_ID,
        parameters: CLIENT_TOOL_PARAMETERS,
        expects_response: true,
      });

      // Guardrail triggered
      client.send(
        JSON.stringify({
          type: "guardrail_triggered",
        })
      );
      await sleep(50);
      expect(onGuardrailTriggered).toHaveBeenCalledTimes(1);

      // End session
      await conversation.endSession();
      expect(status).toEqual("disconnected");

      await sleep(100);
      expect(onDisconnect).toHaveBeenCalledTimes(1);

      server.close();
    }
  );

  it.each(ConversationTypes)(
    "throws upon immediate cancellation (%s)",
    async conversationType => {
      const server = new Server(
        `wss://api.elevenlabs.io/${conversationType}/2`
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => {
          socket.close({
            code: 3000,
            reason: "Test cancellation reason",
            wasClean: true,
          });
          resolve(socket);
        });
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      await expect(async () => {
        await Conversation.startSession({
          signedUrl: `wss://api.elevenlabs.io/${conversationType}/2`,
          connectionDelay: { default: 0 },
          textOnly: conversationType === "text",
        });
        await clientPromise;
      }).rejects.toThrowError(
        expect.objectContaining({
          name: "SessionConnectionError",
          closeCode: 3000,
          closeReason: "Test cancellation reason",
        })
      );
    }
  );

  it.each(ConversationTypes)(
    "terminates when server closes connection (%s)",
    async conversationType => {
      const server = new Server(
        `wss://api.elevenlabs.io/${conversationType}/3`
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const disconnectionPromise = new Promise((resolve, reject) => {
        Conversation.startSession({
          signedUrl: `wss://api.elevenlabs.io/${conversationType}/3`,
          onDisconnect: resolve,
          connectionDelay: { default: 0 },
          textOnly: conversationType === "text",
        });
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const client = await clientPromise;
      client.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
          },
        })
      );

      client.close({
        code: 3000,
        reason: "Test cancellation reason",
        wasClean: true,
      });

      const details = await disconnectionPromise;
      expect(details).toEqual(
        expect.objectContaining({
          reason: "error",
          message: "Test cancellation reason",
          closeCode: 3000,
          closeReason: "Test cancellation reason",
        })
      );
    }
  );

  it.each(ConversationTypes)(
    "marks the session connected before onConnect (%s)",
    async conversationType => {
      const server = new Server(
        `wss://api.elevenlabs.io/${conversationType}/connected-before-onconnect`
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => {
          resolve(socket);
        });
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      let status: Status | null = null;
      let statusAtOnConnect: Status | null = null;

      const conversationPromise = Conversation.startSession({
        signedUrl: `wss://api.elevenlabs.io/${conversationType}/connected-before-onconnect`,
        onConnect: () => {
          statusAtOnConnect = status;
        },
        onStatusChange: value => {
          status = value.status;
        },
        connectionDelay: { default: 0 },
        textOnly: conversationType === "text",
      });

      const client = await clientPromise;
      client.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
          },
        })
      );

      const conversation = await conversationPromise;
      expect(statusAtOnConnect).toBe("connected");
      expect(conversation.isOpen()).toBe(true);

      await conversation.endSession();
      server.close();
    }
  );

  it("preserves the original startup error when cleanup throws", async () => {
    const server = new Server("wss://api.elevenlabs.io/text/startup-error");
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => {
        resolve(socket);
      });
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const originalError = new Error("onConnect failed");
    const startSessionPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/text/startup-error",
      connectionDelay: { default: 0 },
      textOnly: true,
      onConnect: () => {
        throw originalError;
      },
      onDisconnect: () => {
        throw new Error("cleanup failed");
      },
    });

    const client = await clientPromise;
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    await expect(startSessionPromise).rejects.toBe(originalError);

    server.close();
  });
});

const ALIGNMENT = {
  chars: ["H", "i"],
  char_start_times_ms: [0, 50],
  char_durations_ms: [50, 50],
};
const SILENCE_100MS = btoa(String.fromCharCode(...new Uint8Array(3200)));
const SILENCE_1S = btoa(String.fromCharCode(...new Uint8Array(32000)));

async function startPlaybackSession(path: string, callbacks: Callbacks) {
  const server = new Server(`wss://api.elevenlabs.io/voice/${path}`);
  const clientPromise = new Promise<Client>((resolve, reject) => {
    server.on("connection", socket => resolve(socket));
    server.on("error", reject);
    setTimeout(() => reject(new Error("timeout")), 5000);
  });
  const conversationPromise = Conversation.startSession({
    signedUrl: `wss://api.elevenlabs.io/voice/${path}`,
    connectionType: "websocket",
    connectionDelay: { default: 0 },
    ...callbacks,
  });
  const client = await clientPromise;
  client.send(
    JSON.stringify({
      type: "conversation_initiation_metadata",
      conversation_initiation_metadata_event: {
        conversation_id: CONVERSATION_ID,
        agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
      },
    })
  );
  const conversation = await conversationPromise;
  const send = (message: object) => client.send(JSON.stringify(message));
  const sendAudio = (
    eventId: number,
    {
      audio = SILENCE_100MS,
      alignment,
    }: { audio?: string; alignment?: object } = {}
  ) =>
    send({
      type: "audio",
      audio_event: { audio_base_64: audio, event_id: eventId, alignment },
    });
  const sendSpeaker = (eventId: number, voiceId: string) =>
    send({
      type: "agent_speaker",
      agent_speaker_event: { voice_id: voiceId, event_id: eventId },
    });
  return { server, conversation, send, sendAudio, sendSpeaker };
}

describe("Audio alignment playback", () => {
  it("emits alignment when the aligned chunk starts playing, skipping interrupted audio", async () => {
    const onAudioAlignment = vi.fn();
    const onAudioAlignmentPlayback = vi.fn();
    const { server, conversation, send, sendAudio } =
      await startPlaybackSession("alignment-test", {
        onAudioAlignment,
        onAudioAlignmentPlayback,
      });
    const sendAlignedAudio = (eventId: number) =>
      sendAudio(eventId, { alignment: ALIGNMENT });

    sendAlignedAudio(100);
    expect(onAudioAlignment).toHaveBeenCalledWith(ALIGNMENT);
    await vi.waitFor(() =>
      expect(onAudioAlignmentPlayback).toHaveBeenCalledWith({
        event_id: 100,
        alignment: ALIGNMENT,
      })
    );

    send({ type: "interruption", interruption_event: { event_id: 200 } });
    sendAlignedAudio(150);
    await sleep(300);
    expect(onAudioAlignment).toHaveBeenCalledTimes(2);
    expect(onAudioAlignmentPlayback).toHaveBeenCalledTimes(1);

    sendAlignedAudio(250);
    await vi.waitFor(() =>
      expect(onAudioAlignmentPlayback).toHaveBeenLastCalledWith({
        event_id: 250,
        alignment: ALIGNMENT,
      })
    );
    expect(onAudioAlignmentPlayback).toHaveBeenCalledTimes(2);

    await conversation.endSession();
    server.close();
  });
});

describe("Agent speaker playback", () => {
  async function startSpeakerSession(path: string) {
    const onAgentSpeakerChange = vi.fn();
    const session = await startPlaybackSession(path, { onAgentSpeakerChange });
    return { ...session, onAgentSpeakerChange };
  }

  it("reports a new speaker when the audio after it starts playing", async () => {
    const {
      server,
      conversation,
      sendAudio,
      sendSpeaker,
      onAgentSpeakerChange,
    } = await startSpeakerSession("speaker-playback");

    sendAudio(1, { audio: SILENCE_1S });
    sendSpeaker(1, "narrator");
    await sleep(200);
    expect(onAgentSpeakerChange).not.toHaveBeenCalled();

    sendAudio(1);
    await sleep(200);
    expect(onAgentSpeakerChange).not.toHaveBeenCalled();
    await vi.waitFor(
      () => expect(onAgentSpeakerChange).toHaveBeenCalledWith("narrator"),
      { timeout: 3000 }
    );

    await conversation.endSession();
    server.close();
  });

  it("reports the speaker and alignment of a chunk carrying both", async () => {
    const onAgentSpeakerChange = vi.fn();
    const onAudioAlignmentPlayback = vi.fn();
    const { server, conversation, sendAudio, sendSpeaker } =
      await startPlaybackSession("speaker-aligned", {
        onAgentSpeakerChange,
        onAudioAlignmentPlayback,
      });

    sendSpeaker(1, "narrator");
    sendAudio(1, { alignment: ALIGNMENT });
    await vi.waitFor(() =>
      expect(onAudioAlignmentPlayback).toHaveBeenCalledWith({
        event_id: 1,
        alignment: ALIGNMENT,
      })
    );
    expect(onAgentSpeakerChange).toHaveBeenCalledWith("narrator");

    await conversation.endSession();
    server.close();
  });

  it("drops a speaker whose audio was interrupted", async () => {
    const {
      server,
      conversation,
      send,
      sendAudio,
      sendSpeaker,
      onAgentSpeakerChange,
    } = await startSpeakerSession("speaker-interrupted");

    sendAudio(1, { audio: SILENCE_1S });
    sendSpeaker(1, "narrator");
    sendAudio(1);
    send({ type: "interruption", interruption_event: { event_id: 2 } });
    await sleep(1300);
    expect(onAgentSpeakerChange).not.toHaveBeenCalled();

    sendSpeaker(3, "narrator");
    sendAudio(3);
    await vi.waitFor(() =>
      expect(onAgentSpeakerChange).toHaveBeenCalledWith("narrator")
    );

    await conversation.endSession();
    server.close();
  });

  it("drops a speaker interrupted before any of its audio arrived", async () => {
    const {
      server,
      conversation,
      send,
      sendAudio,
      sendSpeaker,
      onAgentSpeakerChange,
    } = await startSpeakerSession("speaker-interrupted-early");

    sendSpeaker(1, "narrator");
    send({ type: "interruption", interruption_event: { event_id: 2 } });
    sendAudio(3);
    await sleep(300);
    expect(onAgentSpeakerChange).not.toHaveBeenCalled();

    await conversation.endSession();
    server.close();
  });

  it("keeps a speaker announced for the response that interrupted", async () => {
    const {
      server,
      conversation,
      send,
      sendAudio,
      sendSpeaker,
      onAgentSpeakerChange,
    } = await startSpeakerSession("speaker-interrupting-response");

    sendSpeaker(2, "narrator");
    send({ type: "interruption", interruption_event: { event_id: 2 } });
    sendAudio(2);
    await vi.waitFor(() =>
      expect(onAgentSpeakerChange).toHaveBeenCalledWith("narrator")
    );

    await conversation.endSession();
    server.close();
  });

  it("keeps a speaker for its own response when stale audio arrives first", async () => {
    const {
      server,
      conversation,
      send,
      sendAudio,
      sendSpeaker,
      onAgentSpeakerChange,
    } = await startSpeakerSession("speaker-stale-audio");

    send({ type: "interruption", interruption_event: { event_id: 2 } });
    sendSpeaker(3, "narrator");
    sendAudio(1);
    sendAudio(3);
    await vi.waitFor(() =>
      expect(onAgentSpeakerChange).toHaveBeenCalledWith("narrator")
    );

    await conversation.endSession();
    server.close();
  });

  it("reports a speaker announced again for a new response only once", async () => {
    const {
      server,
      conversation,
      sendAudio,
      sendSpeaker,
      onAgentSpeakerChange,
    } = await startSpeakerSession("speaker-repeated");

    sendSpeaker(1, "narrator");
    sendAudio(1);
    sendSpeaker(2, "narrator");
    sendAudio(2);
    sendSpeaker(3, "primary");
    sendAudio(3);
    await vi.waitFor(() =>
      expect(onAgentSpeakerChange).toHaveBeenLastCalledWith("primary")
    );
    expect(onAgentSpeakerChange.mock.calls).toEqual([
      ["narrator"],
      ["primary"],
    ]);

    await conversation.endSession();
    server.close();
  });
});

describe("Output resampling", () => {
  const AGENT_SAMPLE_RATE = 16000;

  // The output resampler turns any audio into a 440 Hz tone, so audible output proves it ran
  function fakeLibsampleratePath({
    failOutput,
    outputDelayMs,
  }: {
    failOutput: boolean;
    outputDelayMs: number;
  }) {
    const source = `globalThis.LibSampleRate = {
      create: async (_channels, inputSampleRate, outputSampleRate) => {
        if (inputSampleRate !== ${AGENT_SAMPLE_RATE}) {
          return { full: samples => samples };
        }
        // AudioWorkletGlobalScope has no timers; awaiting compile yields without blocking the worklet.
        // Bound the wait to the worklet clock. A Date.now() spin can starve process()
        // for the rest of the context, so playback never starts.
        const emptyModule = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
        const end = currentTime + ${outputDelayMs} / 1000;
        while (currentTime < end) {
          await WebAssembly.compile(emptyModule);
        }
        if (${failOutput}) {
          throw "invalid outputSampleRate";
        }
        const ratio = outputSampleRate / inputSampleRate;
        return {
          full: samples => {
            const tone = new Float32Array(Math.round(samples.length * ratio));
            for (let i = 0; i < tone.length; i++) {
              tone[i] = Math.sin((2 * Math.PI * 440 * i) / outputSampleRate) * 16000;
            }
            return tone;
          },
        };
      },
    };`;
    return URL.createObjectURL(
      new Blob([source], { type: "application/javascript" })
    );
  }

  // Records worklet URLs per context rate. rejectSampleRate mimics a browser
  // whose AudioContext constructor refuses the agent rate and falls back.
  function installAudioContext({
    rejectSampleRate,
  }: {
    rejectSampleRate: boolean;
  }) {
    const RealAudioContext = window.AudioContext;
    const workletLoads: { sampleRate: number; url: string }[] = [];

    function TestAudioContext(options?: AudioContextOptions) {
      if (rejectSampleRate && options?.sampleRate != null) {
        throw new DOMException(
          "The requested sampleRate is not supported.",
          "NotSupportedError"
        );
      }
      const context = new RealAudioContext(options);
      const worklet = context.audioWorklet;
      const addModule = worklet.addModule.bind(worklet);
      worklet.addModule = ((
        url: string | URL,
        workletOptions?: WorkletOptions
      ) => {
        workletLoads.push({
          sampleRate: context.sampleRate,
          url: String(url),
        });
        return addModule(url, workletOptions);
      }) as typeof worklet.addModule;
      return context;
    }

    vi.spyOn(window, "AudioContext").mockImplementation(
      TestAudioContext as unknown as typeof AudioContext
    );
    return { workletLoads };
  }

  async function startResampledSession({
    path,
    failOutput = false,
    outputDelayMs = 0,
    onConnection,
    onAudioAlignmentPlayback,
  }: {
    path: string;
    failOutput?: boolean;
    outputDelayMs?: number;
    onConnection?: (socket: Client) => void;
    onAudioAlignmentPlayback?: () => void;
  }) {
    // Chromium can construct an AudioContext at the agent rate. Reject that
    // rate so playback falls back to the device rate and must resample.
    // Input still honors the microphone constraint, so report it unsupported
    // or the mic context requests the same rate and throws with the output.
    vi.spyOn(navigator.mediaDevices, "getSupportedConstraints").mockReturnValue(
      {}
    );
    installAudioContext({ rejectSampleRate: true });
    const probe = new AudioContext();
    expect(probe.sampleRate).not.toBe(AGENT_SAMPLE_RATE);
    await probe.close();

    const server = new Server(`wss://api.elevenlabs.io/voice/${path}`);
    server.on("connection", socket => {
      socket.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: `pcm_${AGENT_SAMPLE_RATE}`,
          },
        })
      );
      onConnection?.(socket);
    });
    const statuses: Status[] = [];
    const conversationPromise = Conversation.startSession({
      signedUrl: `wss://api.elevenlabs.io/voice/${path}`,
      connectionType: "websocket",
      connectionDelay: { default: 0 },
      libsampleratePath: fakeLibsampleratePath({ failOutput, outputDelayMs }),
      onStatusChange: ({ status }) => statuses.push(status),
      onAudioAlignmentPlayback,
    });
    return { server, statuses, conversationPromise };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts the session once the resampler is ready", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { server, statuses, conversationPromise } =
      await startResampledSession({ path: "resampler-ready" });

    const conversation = await conversationPromise;
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        `Sample rate ${AGENT_SAMPLE_RATE} not available, resampling`
      )
    );
    expect(statuses.at(-1)).toBe("connected");

    await conversation.endSession();
    server.close();
  });

  it("holds audio that arrives while the resampler loads and plays it through the resampler", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // 1s of silence at pcm_16000; only the resampler makes it audible
    const audio = btoa(String.fromCharCode(...new Uint8Array(32000)));
    const alignment = {
      chars: ["H", "i"],
      char_start_times_ms: [0, 50],
      char_durations_ms: [50, 50],
    };
    const order: string[] = [];
    const { server, conversationPromise } = await startResampledSession({
      path: "resampler-slow",
      outputDelayMs: 300,
      onConnection: socket => {
        // A real socket delivers each message as its own task
        setTimeout(() => {
          socket.send(
            JSON.stringify({
              type: "audio",
              audio_event: { audio_base_64: audio, event_id: 1, alignment },
            })
          );
          order.push("audio sent");
        });
      },
      onAudioAlignmentPlayback: () => order.push("audio played"),
    });

    const conversation = await conversationPromise;
    order.push("connected");
    await vi.waitFor(() => expect(order).toContain("audio played"));
    expect(order).toEqual(["audio sent", "connected", "audio played"]);
    await vi.waitFor(() =>
      expect(conversation.getOutputVolume()).toBeGreaterThan(0.01)
    );

    await conversation.endSession();
    server.close();
  });

  it("fails the session and releases the microphone if the resampler can't be created", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const closeInput = vi.spyOn(MediaDeviceInput.prototype, "close");
    const { server, statuses, conversationPromise } =
      await startResampledSession({
        path: "resampler-error",
        failOutput: true,
      });

    await expect(conversationPromise).rejects.toThrow(
      "Failed to create audio resampler: invalid outputSampleRate"
    );
    expect(statuses.at(-1)).toBe("disconnected");
    expect(closeInput).toHaveBeenCalledTimes(1);

    server.close();
  });

  it("does not load libsamplerate when AudioContext accepts the agent sample rate", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // Firefox reports the microphone sampleRate constraint as unsupported.
    // Playback must still use the agent rate and skip the resampler.
    vi.spyOn(navigator.mediaDevices, "getSupportedConstraints").mockReturnValue(
      {}
    );
    const { workletLoads } = installAudioContext({ rejectSampleRate: false });
    const probe = new AudioContext();
    expect(probe.sampleRate).not.toBe(AGENT_SAMPLE_RATE);
    await probe.close();

    const libsampleratePath = fakeLibsampleratePath({
      failOutput: false,
      outputDelayMs: 0,
    });
    const server = new Server(
      "wss://api.elevenlabs.io/voice/native-agent-rate"
    );
    server.on("connection", socket => {
      socket.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: `pcm_${AGENT_SAMPLE_RATE}`,
          },
        })
      );
    });

    const conversation = await Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/native-agent-rate",
      connectionType: "websocket",
      connectionDelay: { default: 0 },
      libsampleratePath,
    });

    const agentRateLoads = workletLoads.filter(
      load => load.sampleRate === AGENT_SAMPLE_RATE
    );
    expect(agentRateLoads.length).toBeGreaterThan(0);
    expect(agentRateLoads.map(load => load.url)).not.toContain(
      libsampleratePath
    );
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining(
        `Sample rate ${AGENT_SAMPLE_RATE} not available, resampling`
      )
    );

    await conversation.endSession();
    server.close();
  });
});

describe("Connection Types", () => {
  describe("ConnectionFactory", () => {
    it("throws error for unknown connection type", async () => {
      const config = {
        agentId: "test-agent",
        connectionType: "unknown" as never,
      };

      await expect(createConnection(config)).rejects.toThrow(
        "Unknown connection type: unknown"
      );
    });

    it("throws error when signedUrl is used with connectionType webrtc", async () => {
      // @ts-expect-error Testing invalid config: signedUrl doesn't support webrtc
      const config: SessionConfig = {
        signedUrl: "wss://api.elevenlabs.io/voice/test",
        connectionType: "webrtc",
      };

      await expect(createConnection(config)).rejects.toThrow(
        "signedUrl only supports websocket connections"
      );
    });

    it("defaults to webrtc when connectionType is not specified", async () => {
      const config = {
        agentId: "test-agent",
      };

      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status: 404,
          statusText: "Not Found",
        })
      );

      // Should attempt WebRTC (which fetches a conversation token)
      await expect(createConnection(config)).rejects.toThrow(
        "Failed to fetch conversation token for agent test-agent"
      );

      vi.unstubAllGlobals();
    });

    it("defaults to websocket when textOnly is true and connectionType is not specified", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/convai/conversation"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", (socket: Client) => {
          resolve(socket);
        });
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const config = {
        agentId: "test-agent",
        textOnly: true,
      };

      const connectionPromise = createConnection(config);
      const client = await clientPromise;

      client.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
          },
        })
      );

      const connection = await connectionPromise;
      expect(connection).toBeDefined();
      connection.close();
      server.close();
    });
  });

  describe("WebSocket Connection", () => {
    it.each(ConversationTypes)(
      "establishes websocket connection properly (%s)",
      async conversationType => {
        const server = new Server(
          `wss://api.elevenlabs.io/${conversationType}/websocket`
        );
        const clientPromise = new Promise<Client>((resolve, reject) => {
          server.on("connection", (socket: Client) => {
            resolve(socket);
          });
          server.on("error", reject);
          setTimeout(() => reject(new Error("timeout")), 5000);
        });

        const onConnect = vi.fn();
        const onDisconnect = vi.fn();
        const onConversationMetadata = vi.fn();
        let status: Status | null = null;

        const conversationPromise = Conversation.startSession({
          signedUrl: `wss://api.elevenlabs.io/${conversationType}/websocket`,
          connectionType: "websocket",
          onConnect,
          onDisconnect,
          onConversationMetadata,
          onStatusChange: value => {
            status = value.status;
          },
          connectionDelay: { default: 0 },
          textOnly: conversationType === "text",
        });

        const client = await clientPromise;

        // Start session
        client.send(
          JSON.stringify({
            type: "conversation_initiation_metadata",
            conversation_initiation_metadata_event: {
              conversation_id: CONVERSATION_ID,
              agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
            },
          })
        );

        const conversation = await conversationPromise;
        expect(conversation.getId()).toEqual(CONVERSATION_ID);
        await vi.waitFor(() => {
          expect(onConversationMetadata).toHaveBeenCalledExactlyOnceWith({
            conversation_id: CONVERSATION_ID,
            agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
          });
        });
        expect(status).toEqual("connected");
        expect(onConnect).toHaveBeenCalledWith({
          conversationId: CONVERSATION_ID,
        });

        await conversation.endSession();
        expect(status).toEqual("disconnected");

        server.close();
      }
    );

    it("handles websocket connection errors properly", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/voice/websocket-error"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", (socket: Client) => {
          socket.close({
            code: 1006,
            reason: "Connection failed",
            wasClean: false,
          });
          resolve(socket);
        });
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      await expect(async () => {
        await Conversation.startSession({
          signedUrl: "wss://api.elevenlabs.io/voice/websocket-error",
          connectionType: "websocket",
          connectionDelay: { default: 0 },
        });
        await clientPromise;
      }).rejects.toThrowError();

      server.close();
    });
  });

  describe("WebRTC Connection", () => {
    it("fails when fetch returns error for agent id", async () => {
      const config = {
        agentId: "test-agent",
        connectionType: "webrtc" as const,
      };

      // Mock fetch to return an error
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });
      globalThis.fetch = mockFetch;

      await expect(createConnection(config)).rejects.toThrow(
        "Failed to fetch conversation token for agent test-agent"
      );

      // Verify fetch was called with correct URL base (version may vary)
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringMatching(
          /^https:\/\/api\.elevenlabs\.io\/v1\/convai\/conversation\/token\?agent_id=test-agent&source=js_sdk&version=/
        )
      );
    });

    it("uses custom origin when provided in config", async () => {
      const config = {
        agentId: "test-agent",
        connectionType: "webrtc" as const,
        origin: "wss://custom.api.elevenlabs.io",
      };

      // Mock fetch to return an error so we can test the URL
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });
      globalThis.fetch = mockFetch;

      await expect(createConnection(config)).rejects.toThrow(
        "Failed to fetch conversation token for agent test-agent"
      );

      // Verify fetch was called with custom origin converted from WSS to HTTPS
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringMatching(
          /^https:\/\/custom\.api\.elevenlabs\.io\/v1\/convai\/conversation\/token\?agent_id=test-agent&source=js_sdk&version=/
        )
      );
    });

    it("converts WSS origin to HTTPS for API calls", async () => {
      const config = {
        agentId: "test-agent",
        connectionType: "webrtc" as const,
        origin: "wss://eu.api.elevenlabs.io",
      };

      // Mock fetch to return an error so we can test the URL
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });
      globalThis.fetch = mockFetch;

      await expect(createConnection(config)).rejects.toThrow(
        "Failed to fetch conversation token for agent test-agent"
      );

      // Verify WSS was converted to HTTPS
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringMatching(
          /^https:\/\/eu\.api\.elevenlabs\.io\/v1\/convai\/conversation\/token\?agent_id=test-agent&source=js_sdk&version=/
        )
      );
    });

    it("fails when fetch returns no token for agent id", async () => {
      const config = {
        agentId: "test-agent",
        connectionType: "webrtc" as const,
      };

      // Mock fetch to return success but no token
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({}), // No token in response
      });
      globalThis.fetch = mockFetch;

      await expect(createConnection(config)).rejects.toThrow(
        "No conversation token received from API"
      );
    });

    it("requires either conversation token or agent id for webrtc connection", async () => {
      const config = {
        connectionType: "webrtc" as const,
      } as SessionConfig; // Type assertion to test runtime behavior with invalid config

      await expect(createConnection(config)).rejects.toThrow(
        "Either conversationToken or agentId is required for WebRTC connection"
      );
    });
  });
});

describe("Volume Control", () => {
  // Mock AudioContext for testing
  beforeAll(() => {
    globalThis.AudioContext = vi.fn(function MockAudioContext() {
      return {
        sampleRate: 16000,
        currentTime: 0,
        createAnalyser: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
          frequencyBinCount: 1024,
          getByteFrequencyData: vi.fn(),
        })),
        createGain: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
          gain: {
            value: 1,
            cancelScheduledValues: vi.fn(),
          },
        })),
        createMediaStreamSource: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
        })),
        createMediaStreamDestination: vi.fn(() => ({
          stream: new MediaStream(),
          connect: vi.fn(),
        })),
        destination: {},
        audioWorklet: {
          addModule: vi.fn(() => Promise.resolve()),
        },
        state: "running",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        resume: vi.fn(() => Promise.resolve()),
        close: vi.fn(() => Promise.resolve()),
      };
    }) as unknown as typeof AudioContext;

    globalThis.AudioWorkletNode = vi.fn(function MockAudioWorkletNode() {
      return {
        connect: vi.fn(),
        disconnect: vi.fn(),
        port: {
          postMessage: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          start: vi.fn(),
          close: vi.fn(),
        },
      };
    }) as unknown as typeof AudioWorkletNode;

    // Mock getUserMedia by mocking the mediaDevices property
    const mockMediaStream = {
      getTracks: () => [{ stop: vi.fn() }],
      getAudioTracks: () => [{ stop: vi.fn() }],
    };

    if (!globalThis.navigator.mediaDevices) {
      Object.defineProperty(globalThis.navigator, "mediaDevices", {
        value: {
          getUserMedia: vi.fn(() => Promise.resolve(mockMediaStream)),
        },
        writable: true,
      });
    } else {
      vi.spyOn(
        globalThis.navigator.mediaDevices,
        "getUserMedia"
      ).mockImplementation(() => Promise.resolve(mockMediaStream as any));
    }

    // Mock document methods we need for audio element tests
    if (globalThis.document && globalThis.document.body) {
      vi.spyOn(globalThis.document.body, "appendChild").mockImplementation(
        (node: Node) => node
      );
      vi.spyOn(globalThis.document.body, "removeChild").mockImplementation(
        (child: Node) => child
      );
    }
  });

  it("sets volume immediately on WebSocket voice conversation", async () => {
    const server = new Server("wss://api.elevenlabs.io/voice/volume-test");
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    // Create a shared gain node that we can test
    const mockGainNode = {
      gain: {
        value: 1,
        cancelScheduledValues: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const createGainSpy = vi.fn(() => mockGainNode);

    // Override the AudioContext mock for this test
    globalThis.AudioContext = vi.fn(function MockAudioContext() {
      return {
        sampleRate: 16000,
        currentTime: 0,
        createAnalyser: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
          frequencyBinCount: 1024,
          getByteFrequencyData: vi.fn(),
        })),
        createGain: createGainSpy,
        createMediaStreamSource: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
        })),
        createMediaStreamDestination: vi.fn(() => ({
          stream: new MediaStream(),
          connect: vi.fn(),
        })),
        destination: {},
        audioWorklet: {
          addModule: vi.fn(() => Promise.resolve()),
        },
        state: "running",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        resume: vi.fn(() => Promise.resolve()),
        close: vi.fn(() => Promise.resolve()),
      };
    }) as unknown as typeof AudioContext;

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/volume-test",
      connectionDelay: { default: 0 },
      textOnly: false, // Voice conversation
    });

    const client = await clientPromise;

    // Start session
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    const conversation = await conversationPromise;

    // Test volume setting
    conversation.setVolume({ volume: 0.5 });

    // Volume should be applied immediately to gain node
    expect(mockGainNode.gain.value).toBe(0.5);

    // Test another volume change
    conversation.setVolume({ volume: 0.8 });
    expect(mockGainNode.gain.value).toBe(0.8);

    await conversation.endSession();
    server.close();
  });

  it("handles volume setting on text conversation gracefully", async () => {
    const server = new Server("wss://api.elevenlabs.io/text/volume-test");
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/text/volume-test",
      connectionDelay: { default: 0 },
      textOnly: true, // Text conversation
    });

    const client = await clientPromise;

    // Start session
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    const conversation = await conversationPromise;

    // Setting volume on text conversation should throw
    expect(() => {
      // @ts-expect-error setVolume doesn't take arguments for text conversations
      conversation.setVolume({ volume: 0.5 });
    }).toThrow("setVolume is not supported in text conversations");

    await conversation.endSession();
    server.close();
  });

  it("applies volume to new audio chunks in WebSocket connection", async () => {
    const server = new Server(
      "wss://api.elevenlabs.io/voice/volume-audio-test"
    );
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    // Create a shared gain node that we can test
    const mockGainNode = {
      gain: {
        value: 1,
        cancelScheduledValues: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const createGainSpy = vi.fn(() => mockGainNode);

    // Override the AudioContext mock for this test
    globalThis.AudioContext = vi.fn(function MockAudioContext() {
      return {
        sampleRate: 16000,
        currentTime: 0,
        createAnalyser: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
          frequencyBinCount: 1024,
          getByteFrequencyData: vi.fn(),
        })),
        createGain: createGainSpy,
        createMediaStreamSource: vi.fn(() => ({
          connect: vi.fn(),
          disconnect: vi.fn(),
        })),
        createMediaStreamDestination: vi.fn(() => ({
          stream: new MediaStream(),
          connect: vi.fn(),
        })),
        destination: {},
        audioWorklet: {
          addModule: vi.fn(() => Promise.resolve()),
        },
        state: "running",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        resume: vi.fn(() => Promise.resolve()),
        close: vi.fn(() => Promise.resolve()),
      };
    }) as unknown as typeof AudioContext;

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/volume-audio-test",
      connectionDelay: { default: 0 },
      textOnly: false,
    });

    const client = await clientPromise;

    // Start session
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    const conversation = await conversationPromise;

    // Set volume before audio
    conversation.setVolume({ volume: 0.3 });
    expect(mockGainNode.gain.value).toBe(0.3);

    // Send audio - this should maintain the volume
    client.send(
      JSON.stringify({
        type: "audio",
        audio_event: {
          audio_base_64: chunk,
          event_id: Date.now(),
        },
      })
    );

    await sleep(100);

    // Volume should still be maintained
    expect(mockGainNode.gain.value).toBe(0.3);

    await conversation.endSession();
    server.close();
  });
});

describe("Agent Chat Response Part Streaming", () => {
  it("handles streaming text chunks with start, delta, and stop events", async () => {
    const server = new Server("wss://api.elevenlabs.io/text/streaming-test");
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => {
        resolve(socket);
      });
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const onAgentChatResponsePart = vi.fn();
    const streamChunks: Array<{
      text: string;
      type: string;
      event_id: number;
    }> = [];

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/text/streaming-test",
      textOnly: true,
      onAgentChatResponsePart: chunk => {
        onAgentChatResponsePart(chunk);
        streamChunks.push({
          text: chunk.text,
          type: chunk.type,
          event_id: chunk.event_id,
        });
      },
      connectionDelay: { default: 0 },
    });

    const client = await clientPromise;

    // Start session
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    const conversation = await conversationPromise;
    await sleep(100);

    // Send START event
    client.send(
      JSON.stringify({
        type: "agent_chat_response_part",
        text_response_part: {
          text: "",
          type: "start",
          event_id: STREAM_EVENT_ID,
          response_id: "response-1",
        },
      })
    );
    await sleep(50);

    // Send DELTA events with text chunks
    client.send(
      JSON.stringify({
        type: "agent_chat_response_part",
        text_response_part: {
          text: AGENT_CHAT_RESPONSE_CHUNK_1,
          type: "delta",
          event_id: STREAM_EVENT_ID,
          response_id: "response-1",
        },
      })
    );
    await sleep(50);

    client.send(
      JSON.stringify({
        type: "agent_chat_response_part",
        text_response_part: {
          text: AGENT_CHAT_RESPONSE_CHUNK_2,
          type: "delta",
          event_id: STREAM_EVENT_ID,
          response_id: "response-1",
        },
      })
    );
    await sleep(50);

    client.send(
      JSON.stringify({
        type: "agent_chat_response_part",
        text_response_part: {
          text: AGENT_CHAT_RESPONSE_CHUNK_3,
          type: "delta",
          event_id: STREAM_EVENT_ID,
          response_id: "response-1",
        },
      })
    );
    await sleep(50);

    // Send STOP event
    client.send(
      JSON.stringify({
        type: "agent_chat_response_part",
        text_response_part: {
          text: "",
          type: "stop",
          event_id: STREAM_EVENT_ID,
          response_id: "response-1",
        },
      })
    );
    await sleep(50);

    // Verify callback was called for each event
    expect(onAgentChatResponsePart).toHaveBeenCalledTimes(5);

    // Verify the sequence of events
    expect(streamChunks).toHaveLength(5);
    expect(streamChunks[0]).toEqual({
      text: "",
      type: "start",
      event_id: STREAM_EVENT_ID,
    });
    expect(streamChunks[1]).toEqual({
      text: AGENT_CHAT_RESPONSE_CHUNK_1,
      type: "delta",
      event_id: STREAM_EVENT_ID,
    });
    expect(streamChunks[2]).toEqual({
      text: AGENT_CHAT_RESPONSE_CHUNK_2,
      type: "delta",
      event_id: STREAM_EVENT_ID,
    });
    expect(streamChunks[3]).toEqual({
      text: AGENT_CHAT_RESPONSE_CHUNK_3,
      type: "delta",
      event_id: STREAM_EVENT_ID,
    });
    expect(streamChunks[4]).toEqual({
      text: "",
      type: "stop",
      event_id: STREAM_EVENT_ID,
    });

    // Verify the callback received correct data
    expect(onAgentChatResponsePart).toHaveBeenNthCalledWith(1, {
      text: "",
      type: "start",
      event_id: STREAM_EVENT_ID,
      response_id: "response-1",
    });
    expect(onAgentChatResponsePart).toHaveBeenNthCalledWith(2, {
      text: AGENT_CHAT_RESPONSE_CHUNK_1,
      type: "delta",
      event_id: STREAM_EVENT_ID,
      response_id: "response-1",
    });
    expect(onAgentChatResponsePart).toHaveBeenNthCalledWith(3, {
      text: AGENT_CHAT_RESPONSE_CHUNK_2,
      type: "delta",
      event_id: STREAM_EVENT_ID,
      response_id: "response-1",
    });
    expect(onAgentChatResponsePart).toHaveBeenNthCalledWith(4, {
      text: AGENT_CHAT_RESPONSE_CHUNK_3,
      type: "delta",
      event_id: STREAM_EVENT_ID,
      response_id: "response-1",
    });
    expect(onAgentChatResponsePart).toHaveBeenNthCalledWith(5, {
      text: "",
      type: "stop",
      event_id: STREAM_EVENT_ID,
      response_id: "response-1",
    });

    await conversation.endSession();
    server.close();
  });

  it("handles streaming without onAgentChatResponsePart callback", async () => {
    const server = new Server(
      "wss://api.elevenlabs.io/text/streaming-no-callback"
    );
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => {
        resolve(socket);
      });
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    // Start conversation without the callback
    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/text/streaming-no-callback",
      textOnly: true,
      connectionDelay: { default: 0 },
    });

    const client = await clientPromise;

    // Start session
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    const conversation = await conversationPromise;
    await sleep(100);

    // Send streaming events - should not throw even without callback
    expect(() => {
      client.send(
        JSON.stringify({
          type: "agent_chat_response_part",
          text_response_part: {
            text: "",
            type: "start",
            event_id: STREAM_EVENT_ID,
            response_id: "response-ignored",
          },
        })
      );
    }).not.toThrow();

    await sleep(50);

    expect(() => {
      client.send(
        JSON.stringify({
          type: "agent_chat_response_part",
          text_response_part: {
            text: "Hello",
            type: "delta",
            event_id: STREAM_EVENT_ID,
            response_id: "response-ignored",
          },
        })
      );
    }).not.toThrow();

    await sleep(50);

    expect(() => {
      client.send(
        JSON.stringify({
          type: "agent_chat_response_part",
          text_response_part: {
            text: "",
            type: "stop",
            event_id: STREAM_EVENT_ID,
            response_id: "response-ignored",
          },
        })
      );
    }).not.toThrow();

    await conversation.endSession();
    server.close();
  });
});

describe("Device Change Default Device", () => {
  it("successfully changes to default device when no deviceId is provided", async () => {
    const server = new Server(
      "wss://api.elevenlabs.io/voice/default-device-test"
    );
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/default-device-test",
      connectionDelay: { default: 0 },
      textOnly: false,
    });

    const client = await clientPromise;

    // Start session
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: CONVERSATION_ID,
          agent_output_audio_format: OUTPUT_AUDIO_FORMAT,
        },
      })
    );

    const conversation = await conversationPromise;

    // Test that changeInputDevice works without deviceId (uses default)
    await conversation.changeInputDevice({
      sampleRate: 16000,
      format: "pcm",
      // No inputDeviceId provided - should use browser default
    });
    // Success - the device change completed without throwing

    // Test that changeOutputDevice works without deviceId (uses default)
    try {
      await conversation.changeOutputDevice({
        sampleRate: 16000,
        format: "pcm",
        // No outputDeviceId provided - should use browser default
      });
      // Success - the device change completed without throwing
    } catch (error) {
      // In headless browsers, setSinkId may fail with AbortError
      // This is a known limitation of headless browser environments
      if (error instanceof DOMException && error.name === "AbortError") {
        console.warn(
          "Failed to change device on existing output, recreating:",
          error
        );
        // This is expected in headless environments - test passes
      } else {
        throw error; // Re-throw unexpected errors
      }
    }

    await conversation.endSession();
    server.close();
  });
});

describe("Wake Lock", () => {
  let originalWakeLock: WakeLock | undefined;
  let visibilityChangeListeners: (() => void)[] = [];

  beforeAll(() => {
    originalWakeLock = navigator.wakeLock;

    vi.spyOn(document, "addEventListener").mockImplementation(
      (type: string, listener: any) => {
        if (type === "visibilitychange") {
          visibilityChangeListeners.push(listener);
        }
      }
    );

    vi.spyOn(document, "removeEventListener").mockImplementation(
      (type: string, listener: any) => {
        if (type === "visibilitychange") {
          visibilityChangeListeners = visibilityChangeListeners.filter(
            l => l !== listener
          );
        }
      }
    );
  });

  afterEach(() => {
    visibilityChangeListeners = [];
  });

  afterAll(() => {
    // Restore original wakeLock
    if (originalWakeLock) {
      Object.defineProperty(navigator, "wakeLock", {
        value: originalWakeLock,
        writable: true,
        configurable: true,
      });
    }
    vi.restoreAllMocks();
  });

  const mockWakeLockSentinel = (released = false) => ({
    released,
    release: vi.fn(() => Promise.resolve()),
    onrelease: null,
    type: "screen" as WakeLockType,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(() => true),
  });

  const setupMockWakeLock = (
    requestFn: () => Promise<WakeLockSentinel>
  ): WakeLock => {
    const mockWakeLock = {
      request: vi.fn(requestFn),
    };
    Object.defineProperty(navigator, "wakeLock", {
      value: mockWakeLock,
      writable: true,
      configurable: true,
    });
    return mockWakeLock;
  };

  it("acquires wake lock by default when starting session", async () => {
    const mockSentinel = mockWakeLockSentinel();
    const mockWakeLock = setupMockWakeLock(() => Promise.resolve(mockSentinel));

    const server = new Server("wss://api.elevenlabs.io/voice/wakelock-default");
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/wakelock-default",
      connectionDelay: { default: 0 },
      textOnly: false,
    });

    const client = await clientPromise;
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: "TEST_CONVERSATION_ID",
          agent_output_audio_format: "pcm_16000",
        },
      })
    );

    const conversation = await conversationPromise;

    expect(mockWakeLock.request).toHaveBeenCalledWith("screen");

    await conversation.endSession();
    server.close();
  });

  it("does not acquire wake lock when useWakeLock is false", async () => {
    const mockSentinel = mockWakeLockSentinel();
    const mockWakeLock = setupMockWakeLock(() => Promise.resolve(mockSentinel));

    const server = new Server(
      "wss://api.elevenlabs.io/voice/wakelock-disabled"
    );
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/wakelock-disabled",
      connectionDelay: { default: 0 },
      textOnly: false,
      useWakeLock: false,
    });

    const client = await clientPromise;
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: "TEST_CONVERSATION_ID",
          agent_output_audio_format: "pcm_16000",
        },
      })
    );

    const conversation = await conversationPromise;

    // Verify wake lock was NOT requested
    expect(mockWakeLock.request).not.toHaveBeenCalled();

    await conversation.endSession();
    server.close();
  });

  it("releases wake lock when session ends", async () => {
    const mockSentinel = mockWakeLockSentinel();
    setupMockWakeLock(() => Promise.resolve(mockSentinel));

    const server = new Server("wss://api.elevenlabs.io/voice/wakelock-release");
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/wakelock-release",
      connectionDelay: { default: 0 },
      textOnly: false,
    });

    const client = await clientPromise;
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: "TEST_CONVERSATION_ID",
          agent_output_audio_format: "pcm_16000",
        },
      })
    );

    const conversation = await conversationPromise;

    await conversation.endSession();

    expect(mockSentinel.release).toHaveBeenCalled();

    server.close();
  });

  it("re-acquires wake lock when page becomes visible and lock was released", async () => {
    let requestCallCount = 0;
    const firstSentinel = mockWakeLockSentinel(true); // Already released
    const secondSentinel = mockWakeLockSentinel(false);

    setupMockWakeLock(() => {
      requestCallCount++;
      if (requestCallCount === 1) {
        return Promise.resolve(firstSentinel);
      }
      return Promise.resolve(secondSentinel);
    });

    const server = new Server(
      "wss://api.elevenlabs.io/voice/wakelock-reacquire"
    );
    const clientPromise = new Promise<Client>((resolve, reject) => {
      server.on("connection", socket => resolve(socket));
      server.on("error", reject);
      setTimeout(() => reject(new Error("timeout")), 5000);
    });

    const conversationPromise = Conversation.startSession({
      signedUrl: "wss://api.elevenlabs.io/voice/wakelock-reacquire",
      connectionDelay: { default: 0 },
      textOnly: false,
    });

    const client = await clientPromise;
    client.send(
      JSON.stringify({
        type: "conversation_initiation_metadata",
        conversation_initiation_metadata_event: {
          conversation_id: "TEST_CONVERSATION_ID",
          agent_output_audio_format: "pcm_16000",
        },
      })
    );

    const conversation = await conversationPromise;

    expect(requestCallCount).toBe(1);

    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });

    visibilityChangeListeners.forEach(listener => listener());

    await sleep(100);

    expect(requestCallCount).toBe(2);

    await conversation.endSession();
    server.close();
  });

  async function startWakeLockSession(
    name: string,
    options: { useWakeLock?: boolean } = {}
  ) {
    const signedUrl = `wss://api.elevenlabs.io/voice/${name}`;
    const server = new Server(signedUrl);
    server.on("connection", socket => {
      socket.send(
        JSON.stringify({
          type: "conversation_initiation_metadata",
          conversation_initiation_metadata_event: {
            conversation_id: "TEST_CONVERSATION_ID",
            agent_output_audio_format: "pcm_16000",
          },
        })
      );
    });

    const conversation = await Conversation.startSession({
      signedUrl,
      connectionDelay: { default: 0 },
      textOnly: false,
      ...options,
    });
    return { conversation, server };
  }

  const returnToPage = () => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    visibilityChangeListeners.forEach(listener => listener());
  };

  const createPendingWakeLock = () => {
    let resolve!: (sentinel: WakeLockSentinel) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<WakeLockSentinel>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  const refuseWakeLock = () =>
    Promise.reject(new DOMException("page is hidden", "NotAllowedError"));

  it("requests the wake lock again on the next return after a refused one", async () => {
    const mockWakeLock = setupMockWakeLock(refuseWakeLock);
    vi.mocked(mockWakeLock.request).mockResolvedValueOnce(
      mockWakeLockSentinel(true)
    );
    const { conversation, server } = await startWakeLockSession(
      "wakelock-refused-return"
    );

    returnToPage();
    await sleep(0);
    expect(mockWakeLock.request).toHaveBeenCalledTimes(2);

    const mockSentinel = mockWakeLockSentinel();
    vi.mocked(mockWakeLock.request).mockResolvedValue(mockSentinel);
    returnToPage();
    await sleep(0);
    returnToPage();
    await sleep(0);
    expect(mockWakeLock.request).toHaveBeenCalledTimes(3);

    await conversation.endSession();
    expect(mockSentinel.release).toHaveBeenCalledTimes(1);
    server.close();
  });

  it("requests the wake lock on return when the first request was refused", async () => {
    const mockSentinel = mockWakeLockSentinel();
    const mockWakeLock = setupMockWakeLock(() => Promise.resolve(mockSentinel));
    vi.mocked(mockWakeLock.request).mockImplementationOnce(refuseWakeLock);
    const { conversation, server } = await startWakeLockSession(
      "wakelock-refused-first"
    );

    returnToPage();
    await sleep(0);
    expect(mockWakeLock.request).toHaveBeenCalledTimes(2);

    await conversation.endSession();
    expect(mockSentinel.release).toHaveBeenCalledTimes(1);
    expect(visibilityChangeListeners).toHaveLength(0);
    server.close();
  });

  it.each([
    { outcome: "granted", requests: 2 },
    { outcome: "refused", requests: 3 },
  ])(
    "holds one wake lock when the page is shown again before a request is $outcome",
    async ({ outcome, requests }) => {
      const pending = createPendingWakeLock();
      const mockSentinel = mockWakeLockSentinel();
      const mockWakeLock = setupMockWakeLock(() =>
        Promise.resolve(mockSentinel)
      );
      vi.mocked(mockWakeLock.request)
        .mockResolvedValueOnce(mockWakeLockSentinel(true))
        .mockReturnValueOnce(pending.promise);
      const { conversation, server } = await startWakeLockSession(
        `wakelock-overlap-${outcome}`
      );

      returnToPage();
      returnToPage();
      await sleep(0);
      expect(mockWakeLock.request).toHaveBeenCalledTimes(2);

      if (outcome === "granted") {
        pending.resolve(mockSentinel);
      } else {
        pending.reject(new DOMException("page is hidden", "NotAllowedError"));
      }
      await sleep(0);
      expect(mockWakeLock.request).toHaveBeenCalledTimes(requests);

      await conversation.endSession();
      expect(mockSentinel.release).toHaveBeenCalledTimes(1);
      server.close();
    }
  );

  it("releases a wake lock granted after the session ended", async () => {
    const pending = createPendingWakeLock();
    const mockWakeLock = setupMockWakeLock(() => pending.promise);
    vi.mocked(mockWakeLock.request).mockResolvedValueOnce(
      mockWakeLockSentinel(true)
    );
    const { conversation, server } = await startWakeLockSession(
      "wakelock-late-grant"
    );

    returnToPage();
    returnToPage();
    await sleep(0);
    await conversation.endSession();

    const mockSentinel = mockWakeLockSentinel();
    pending.resolve(mockSentinel);
    await sleep(0);
    expect(mockSentinel.release).toHaveBeenCalledTimes(1);
    expect(mockWakeLock.request).toHaveBeenCalledTimes(2);
    server.close();
  });

  it("does not request a wake lock on return when useWakeLock is false", async () => {
    const mockWakeLock = setupMockWakeLock(() =>
      Promise.resolve(mockWakeLockSentinel())
    );
    const { conversation, server } = await startWakeLockSession(
      "wakelock-disabled-return",
      { useWakeLock: false }
    );

    returnToPage();
    await sleep(0);
    expect(mockWakeLock.request).not.toHaveBeenCalled();

    await conversation.endSession();
    server.close();
  });

  it("releases wake lock on connection error during session setup", async () => {
    const mockSentinel = mockWakeLockSentinel();
    setupMockWakeLock(() => Promise.resolve(mockSentinel));

    const server = new Server(
      "wss://api.elevenlabs.io/voice/wakelock-setup-error"
    );

    server.on("connection", socket => {
      socket.close({
        code: 3000,
        reason: "Test setup error",
        wasClean: true,
      });
    });

    await expect(
      Conversation.startSession({
        signedUrl: "wss://api.elevenlabs.io/voice/wakelock-setup-error",
        connectionDelay: { default: 0 },
        textOnly: false,
      })
    ).rejects.toThrow();

    expect(mockSentinel.release).toHaveBeenCalled();

    server.close();
  });
});

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
