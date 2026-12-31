import { it, expect, describe, vi, beforeEach, onTestFinished } from "vitest";
import { Server } from "mock-socket";
import type { Client } from "mock-socket";
import {
  Scribe,
  AudioFormat,
  CommitStrategy,
  RealtimeEvents,
  RealtimeConnection,
} from "./index.js";
import {
  setScribeMicrophoneSetup,
  getScribeMicrophoneSetup,
} from "./microphone.js";

const TEST_TOKEN = "sutkn_123";
const TEST_MODEL_ID = "scribe_v2_realtime";
const TEST_SESSION_ID = "test-session-id";
const PARTIAL_TRANSCRIPT_TEXT = "Hello, this is a partial";
const COMMITTED_TRANSCRIPT_TEXT = "Hello, this is a committed transcript.";
const SCRIBE_WS_URL = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";

/**
 * Starts a mock Scribe server and resolves with the query params the client
 * connected with. The mock server matches on the URL without its query part, so
 * inspecting the client URI is the only way to assert on the URI that was built.
 * Call before connecting so the connection listener is already attached.
 */
function connectionQuery(): Promise<URLSearchParams> {
  const server = new Server(SCRIBE_WS_URL);
  onTestFinished(() => server.close());

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("timed out waiting for connection")),
      5000
    );
    onTestFinished(() => clearTimeout(timeout));

    server.on("connection", socket =>
      resolve(new URL(socket.url).searchParams)
    );
    server.on("error", reject);
  });
}

describe("Scribe", () => {
  describe("WebSocket URI Building", () => {
    it("builds URI with required parameters", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it("builds URI with commit strategy", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123&commit_strategy=vad"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        commitStrategy: CommitStrategy.VAD,
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it("builds URI with language code", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123&language_code=en"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        languageCode: "en",
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it("builds URI with custom base URI", () => {
      const server = new Server(
        "wss://custom.api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        baseUri: "wss://custom.api.elevenlabs.io",
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it("throws error when modelId is missing", () => {
      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: "",
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
        });
      }).toThrow("modelId is required");
    });
  });

  describe("Parameter Validation", () => {
    it("validates vadSilenceThresholdSecs is above 0.3", () => {
      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          vadSilenceThresholdSecs: 0.2,
        });
      }).toThrow("vadSilenceThresholdSecs must be between 0.3 and 3.0");
    });

    it("validates vadSilenceThresholdSecs is below or equal to 3.0", () => {
      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          vadSilenceThresholdSecs: 3.5,
        });
      }).toThrow("vadSilenceThresholdSecs must be between 0.3 and 3.0");
    });

    it("validates vadThreshold is within range", () => {
      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          vadThreshold: 0.05,
        });
      }).toThrow("vadThreshold must be between 0.1 and 0.9");

      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          vadThreshold: 1.5,
        });
      }).toThrow("vadThreshold must be between 0.1 and 0.9");
    });

    it("validates minSpeechDurationMs is within range", () => {
      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          minSpeechDurationMs: 40,
        });
      }).toThrow("minSpeechDurationMs must be between 50 and 2000");

      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          minSpeechDurationMs: 3000,
        });
      }).toThrow("minSpeechDurationMs must be between 50 and 2000");
    });

    it("validates minSilenceDurationMs is within range", () => {
      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          minSilenceDurationMs: 40,
        });
      }).toThrow("minSilenceDurationMs must be between 50 and 2000");

      expect(() => {
        Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          minSilenceDurationMs: 3000,
        });
      }).toThrow("minSilenceDurationMs must be between 50 and 2000");
    });

    it.each([
      ["vadSilenceThresholdSecs", 0.3, 3.0],
      ["vadThreshold", 0.1, 0.9],
      ["minSpeechDurationMs", 50, 2000],
      ["minSilenceDurationMs", 50, 2000],
    ])("treats the %s bounds as inclusive", (option, min, max) => {
      const server = new Server(SCRIBE_WS_URL);

      expect(() => {
        const connection = Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          [option]: min,
        });
        connection.close();
      }).not.toThrow();

      expect(() => {
        const connection = Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          [option]: max,
        });
        connection.close();
      }).not.toThrow();

      server.close();
    });

    it("builds URI with secondaryLanguages as repeated query params", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        secondaryLanguages: ["nl", "de"],
      });
      onTestFinished(() => connection.close());

      expect((await query).getAll("secondary_languages")).toEqual(["nl", "de"]);
    });

    it("builds URI with a single entityDetection value", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityDetection: "all",
      });
      onTestFinished(() => connection.close());

      expect((await query).getAll("entity_detection")).toEqual(["all"]);
    });

    it("builds URI with entityDetection as repeated query params for a list", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityDetection: ["pii", "email_address"],
      });
      onTestFinished(() => connection.close());

      expect((await query).getAll("entity_detection")).toEqual([
        "pii",
        "email_address",
      ]);
    });

    it("builds URI with entityRedaction as repeated query params for a list", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityRedaction: ["pii", "email_address"],
      });
      onTestFinished(() => connection.close());

      const resolved = await query;
      expect(resolved.getAll("entity_redaction")).toEqual([
        "pii",
        "email_address",
      ]);
      expect(resolved.has("entity_redaction_mode")).toBe(false);
    });

    it("builds URI with entity_redaction_mode when entityRedactionMode is set", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityRedaction: "all",
        entityRedactionMode: "entity_type",
      });
      onTestFinished(() => connection.close());

      const resolved = await query;
      expect(resolved.getAll("entity_redaction")).toEqual(["all"]);
      expect(resolved.get("entity_redaction_mode")).toBe("entity_type");
    });

    it("builds URI with transcript_edit when transcriptEdit is set", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        transcriptEdit: "Write all numbers as digits",
      });
      onTestFinished(() => connection.close());

      expect((await query).get("transcript_edit")).toBe(
        "Write all numbers as digits"
      );
    });

    it("builds URI with diarize and infer_speaker_names when set", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: "scribe_v3_live",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        diarize: true,
        inferSpeakerNames: true,
      });
      onTestFinished(() => connection.close());

      const resolved = await query;
      expect(resolved.get("diarize")).toBe("true");
      expect(resolved.get("infer_speaker_names")).toBe("true");
    });

    it.each([
      { filterBackgroundAudio: false, expected: "false" },
      { filterBackgroundAudio: true, expected: "true" },
    ])(
      "builds URI with filter_background_audio=$expected when filterBackgroundAudio is $filterBackgroundAudio",
      async ({ filterBackgroundAudio, expected }) => {
        const query = connectionQuery();

        const connection = Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          filterBackgroundAudio,
        });
        onTestFinished(() => connection.close());

        expect((await query).get("filter_background_audio")).toBe(expected);
      }
    );

    it("omits filter_background_audio and secondary_languages when not specified", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
      onTestFinished(() => connection.close());

      const resolved = await query;
      expect(resolved.has("filter_background_audio")).toBe(false);
      expect(resolved.has("secondary_languages")).toBe(false);
      expect(resolved.has("entity_detection")).toBe(false);
      expect(resolved.has("entity_redaction")).toBe(false);
      expect(resolved.has("entity_redaction_mode")).toBe(false);
      expect(resolved.has("transcript_edit")).toBe(false);
      expect(resolved.has("diarize")).toBe(false);
      expect(resolved.has("infer_speaker_names")).toBe(false);
    });

    it("builds URI with keyterms as repeated query params", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123&keyterms=ElevenLabs&keyterms=Scribe"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        keyterms: ["ElevenLabs", "Scribe"],
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it("builds URI with noVerbatim", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123&no_verbatim=true"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        noVerbatim: true,
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it("builds URI with includeLanguageDetection", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123&include_language_detection=true"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        includeLanguageDetection: true,
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });

    it.each([
      { enableLogging: false, expected: "false" },
      { enableLogging: true, expected: "true" },
    ])(
      "builds URI with enable_logging=$expected when enableLogging is $enableLogging",
      async ({ enableLogging, expected }) => {
        const query = connectionQuery();

        const connection = Scribe.connect({
          token: TEST_TOKEN,
          modelId: TEST_MODEL_ID,
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
          enableLogging,
        });
        onTestFinished(() => connection.close());

        expect((await query).get("enable_logging")).toBe(expected);
      }
    );

    it("omits enable_logging when enableLogging is not set", async () => {
      const query = connectionQuery();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
      onTestFinished(() => connection.close());

      expect((await query).has("enable_logging")).toBe(false);
    });

    it("accepts valid parameter values", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123&vad_silence_threshold_secs=1.5&vad_threshold=0.5&min_speech_duration_ms=100&min_silence_duration_ms=200"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        vadSilenceThresholdSecs: 1.5,
        vadThreshold: 0.5,
        minSpeechDurationMs: 100,
        minSilenceDurationMs: 200,
      });

      expect(connection).toBeDefined();

      connection.close();
      server.close();
    });
  });

  describe("Connection and Events", () => {
    it("handles session_started event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onSessionStarted = vi.fn();
      const onOpen = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.OPEN, onOpen);
      connection.on(RealtimeEvents.SESSION_STARTED, onSessionStarted);

      const client = await clientPromise;

      // Wait for open event
      await sleep(100);
      expect(onOpen).toHaveBeenCalledTimes(1);

      // Send session_started message
      client.send(
        JSON.stringify({
          message_type: "session_started",
          session_id: TEST_SESSION_ID,
        })
      );

      await sleep(100);
      expect(onSessionStarted).toHaveBeenCalledTimes(1);
      expect(onSessionStarted).toHaveBeenCalledWith({
        message_type: "session_started",
        session_id: TEST_SESSION_ID,
      });

      connection.close();
      server.close();
    });

    it("handles partial_transcript event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onPartialTranscript = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, onPartialTranscript);

      const client = await clientPromise;
      await sleep(100);

      // Send partial_transcript message
      client.send(
        JSON.stringify({
          message_type: "partial_transcript",
          transcript: PARTIAL_TRANSCRIPT_TEXT,
        })
      );

      await sleep(100);
      expect(onPartialTranscript).toHaveBeenCalledTimes(1);
      expect(onPartialTranscript).toHaveBeenCalledWith({
        message_type: "partial_transcript",
        transcript: PARTIAL_TRANSCRIPT_TEXT,
      });

      connection.close();
      server.close();
    });

    it("handles committed_transcript event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onCommittedTranscript = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, onCommittedTranscript);

      const client = await clientPromise;
      await sleep(100);

      // Send committed_transcript message
      client.send(
        JSON.stringify({
          message_type: "committed_transcript",
          transcript: COMMITTED_TRANSCRIPT_TEXT,
        })
      );

      await sleep(100);
      expect(onCommittedTranscript).toHaveBeenCalledTimes(1);
      expect(onCommittedTranscript).toHaveBeenCalledWith({
        message_type: "committed_transcript",
        transcript: COMMITTED_TRANSCRIPT_TEXT,
      });

      connection.close();
      server.close();
    });

    it("handles final_transcript event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onFinalTranscript = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.FINAL_TRANSCRIPT, onFinalTranscript);

      const client = await clientPromise;
      await sleep(100);

      client.send(
        JSON.stringify({
          message_type: "final_transcript",
          text: "Hello world",
        })
      );

      await sleep(100);
      expect(onFinalTranscript).toHaveBeenCalledTimes(1);
      expect(onFinalTranscript).toHaveBeenCalledWith({
        message_type: "final_transcript",
        text: "Hello world",
      });

      connection.close();
      server.close();
    });

    it("handles final_transcript_with_timestamps event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onFinalTranscriptWithTimestamps = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(
        RealtimeEvents.FINAL_TRANSCRIPT_WITH_TIMESTAMPS,
        onFinalTranscriptWithTimestamps
      );

      const client = await clientPromise;
      await sleep(100);

      const payload = {
        message_type: "final_transcript_with_timestamps",
        text: "Hello world",
        language_code: "en",
        words: [
          { text: "Hello", start: 0, end: 0.5, type: "word" },
          {
            text: "[laughter]",
            start: 0.5,
            end: 1,
            type: "audio_event",
            channel_index: 0,
          },
        ],
      };
      client.send(JSON.stringify(payload));

      await sleep(100);
      expect(onFinalTranscriptWithTimestamps).toHaveBeenCalledTimes(1);
      expect(onFinalTranscriptWithTimestamps).toHaveBeenCalledWith(payload);

      connection.close();
      server.close();
    });

    it("handles committed_transcript_entities event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onCommittedTranscriptEntities = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityDetection: "all",
      });

      connection.on(
        RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES,
        onCommittedTranscriptEntities
      );

      const client = await clientPromise;
      await sleep(100);

      const payload = {
        message_type: "committed_transcript_entities",
        text: "Call me at 555-123-4567",
        entities: [
          {
            text: "555-123-4567",
            entity_type: "phone_number",
            start_char: 11,
            end_char: 23,
          },
        ],
      };
      client.send(JSON.stringify(payload));

      await sleep(100);
      expect(onCommittedTranscriptEntities).toHaveBeenCalledTimes(1);
      expect(onCommittedTranscriptEntities).toHaveBeenCalledWith(payload);

      connection.close();
      server.close();
    });

    it("handles edited_transcript event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onEditedTranscript = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        transcriptEdit: "Write all numbers as digits",
      });

      connection.on(RealtimeEvents.EDITED_TRANSCRIPT, onEditedTranscript);

      const client = await clientPromise;
      await sleep(100);

      const payload = {
        message_type: "edited_transcript",
        text: "our office is open from nine to five",
        edited_text: "our office is open from 9 to 5",
      };
      client.send(JSON.stringify(payload));

      await sleep(100);
      expect(onEditedTranscript).toHaveBeenCalledTimes(1);
      expect(onEditedTranscript).toHaveBeenCalledWith(payload);

      connection.close();
      server.close();
    });

    it("handles redacted_transcript event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onRedactedTranscript = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityRedaction: "all",
      });

      connection.on(RealtimeEvents.REDACTED_TRANSCRIPT, onRedactedTranscript);

      const client = await clientPromise;
      await sleep(100);

      const payload = {
        message_type: "redacted_transcript",
        text: "John is here",
        redacted_text: "{NAME_0} is here",
      };
      client.send(JSON.stringify(payload));

      await sleep(100);
      expect(onRedactedTranscript).toHaveBeenCalledTimes(1);
      expect(onRedactedTranscript).toHaveBeenCalledWith(payload);

      connection.close();
      server.close();
    });

    it("handles diarized_transcript, speakers_merged and speaker_names events", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v3_live&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onDiarizedTranscript = vi.fn();
      const onSpeakersMerged = vi.fn();
      const onSpeakerNames = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: "scribe_v3_live",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        diarize: true,
        inferSpeakerNames: true,
      });

      connection.on(RealtimeEvents.DIARIZED_TRANSCRIPT, onDiarizedTranscript);
      connection.on(RealtimeEvents.SPEAKERS_MERGED, onSpeakersMerged);
      connection.on(RealtimeEvents.SPEAKER_NAMES, onSpeakerNames);

      const client = await clientPromise;
      await sleep(100);

      const diarized = {
        message_type: "diarized_transcript",
        segment_index: 0,
        text: "Hello",
        words: [
          {
            text: "Hello",
            start: 0,
            end: 0.5,
            type: "word",
            speaker_id: "speaker_1",
            logprob: -0.1,
          },
        ],
      };
      const merged = {
        message_type: "speakers_merged",
        from_speaker_id: "speaker_1",
        to_speaker_id: "speaker_0",
      };
      const names = {
        message_type: "speaker_names",
        speaker_names: { speaker_0: "Anna" },
      };
      for (const payload of [diarized, merged, names]) {
        client.send(JSON.stringify(payload));
      }

      await sleep(100);
      expect(onDiarizedTranscript).toHaveBeenCalledTimes(1);
      expect(onDiarizedTranscript).toHaveBeenCalledWith(diarized);
      expect(onSpeakersMerged).toHaveBeenCalledTimes(1);
      expect(onSpeakersMerged).toHaveBeenCalledWith(merged);
      expect(onSpeakerNames).toHaveBeenCalledTimes(1);
      expect(onSpeakerNames).toHaveBeenCalledWith(names);

      connection.close();
      server.close();
    });

    it("routes invalid_request to both its listener and the generic error event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onInvalidRequest = vi.fn();
      const onError = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.INVALID_REQUEST, onInvalidRequest);
      connection.on(RealtimeEvents.ERROR, onError);

      const client = await clientPromise;
      await sleep(100);

      const payload = {
        message_type: "invalid_request",
        error: "Number of keyterms cannot exceed 50. You provided 51 keyterms.",
      };
      client.send(JSON.stringify(payload));

      await sleep(100);
      expect(onInvalidRequest).toHaveBeenCalledTimes(1);
      expect(onInvalidRequest).toHaveBeenCalledWith(payload);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(payload);

      connection.close();
      server.close();
    });

    it("handles error event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onError = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.ERROR, onError);

      const client = await clientPromise;
      await sleep(100);

      // Send error message
      client.send(
        JSON.stringify({
          message_type: "error",
          error: "Test error message",
        })
      );

      await sleep(100);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith({
        message_type: "error",
        error: "Test error message",
      });

      connection.close();
      server.close();
    });

    it("normalizes malformed WebSocket messages as Scribe errors", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
      const onError = vi.fn();
      connection.on(RealtimeEvents.ERROR, onError);

      const client = await clientPromise;
      await sleep(100);
      client.send("not valid JSON");

      await sleep(100);
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({
          message_type: "error",
          error: expect.stringContaining("Failed to parse message:"),
        })
      );

      connection.close();
      server.close();
    });

    it("normalizes WebSocket error events as Scribe errors", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
      const onError = vi.fn();
      connection.on(RealtimeEvents.ERROR, onError);

      const client = await clientPromise;
      await sleep(100);
      client.target.dispatchEvent(new Event("error"));

      await sleep(100);
      expect(onError).toHaveBeenCalledWith({
        message_type: "error",
        error: "WebSocket error",
      });

      connection.close();
      server.close();
    });

    it("normalizes unexpected WebSocket closes as Scribe errors", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
      const onError = vi.fn();
      connection.on(RealtimeEvents.ERROR, onError);

      const client = await clientPromise;
      await sleep(100);
      client.close({ code: 1011, reason: "server failed", wasClean: false });

      await sleep(100);
      expect(onError).toHaveBeenCalledWith({
        message_type: "error",
        error: "WebSocket closed unexpectedly: 1011 - server failed",
      });

      server.close();
    });

    it("handles auth_error event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onAuthError = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.AUTH_ERROR, onAuthError);

      const client = await clientPromise;
      await sleep(100);

      // Send auth_error message
      client.send(
        JSON.stringify({
          message_type: "auth_error",
          message: "Invalid token",
        })
      );

      await sleep(100);
      expect(onAuthError).toHaveBeenCalledTimes(1);
      expect(onAuthError).toHaveBeenCalledWith({
        message_type: "auth_error",
        message: "Invalid token",
      });

      connection.close();
      server.close();
    });

    it("handles close event", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onClose = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.CLOSE, onClose);

      await clientPromise;
      await sleep(100);

      // Close connection
      connection.close();

      await sleep(100);
      expect(onClose).toHaveBeenCalledTimes(1);

      server.close();
    });
  });

  describe("Sending Audio and Commit", () => {
    it("sends audio chunks", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      const client = await clientPromise;
      const onMessageSend = vi.fn();
      client.on("message", onMessageSend);

      await sleep(100);

      // Send audio chunk
      const testAudioBase64 = "dGVzdCBhdWRpbyBkYXRh"; // "test audio data" in base64
      connection.send({ audioBase64: testAudioBase64 });

      await sleep(100);
      expect(onMessageSend).toHaveBeenCalledTimes(1);

      const sentMessage = JSON.parse(onMessageSend.mock.calls[0][0]);
      expect(sentMessage).toEqual({
        message_type: "input_audio_chunk",
        audio_base_64: testAudioBase64,
        commit: false,
        sample_rate: 16000,
      });

      connection.close();
      server.close();
    });

    it("sends commit message", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      const client = await clientPromise;
      const onMessageSend = vi.fn();
      client.on("message", onMessageSend);

      await sleep(100);

      // Send commit
      connection.commit();

      await sleep(100);
      expect(onMessageSend).toHaveBeenCalledTimes(1);

      const sentMessage = JSON.parse(onMessageSend.mock.calls[0][0]);
      expect(sentMessage).toEqual({
        message_type: "input_audio_chunk",
        audio_base_64: "",
        commit: true,
        sample_rate: 16000,
      });

      connection.close();
      server.close();
    });

    it("throws error when sending audio before connection is open", () => {
      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      // Try to send before connection is established
      expect(() => {
        connection.send({ audioBase64: "dGVzdA==" });
      }).toThrow("WebSocket is not connected");

      connection.close();
    });

    it("throws error when committing before connection is open", () => {
      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      // Try to commit before connection is established
      expect(() => {
        connection.commit();
      }).toThrow("WebSocket is not connected");

      connection.close();
    });

    it("sends audio with custom sample rate", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_44100,
        sampleRate: 44100,
      });

      const client = await clientPromise;
      const onMessageSend = vi.fn();
      client.on("message", onMessageSend);

      await sleep(100);

      // Send audio chunk with custom sample rate
      const testAudioBase64 = "dGVzdCBhdWRpbyBkYXRh";
      connection.send({
        audioBase64: testAudioBase64,
        sampleRate: 48000,
      });

      await sleep(100);

      const sentMessage = JSON.parse(onMessageSend.mock.calls[0][0]);
      expect(sentMessage.sample_rate).toBe(48000);

      connection.close();
      server.close();
    });
  });

  describe("Event Listener Management", () => {
    it("can add and remove event listeners", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=test-token-123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onPartialTranscript = vi.fn();

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, onPartialTranscript);

      const client = await clientPromise;
      await sleep(100);

      // Send partial transcript - should trigger callback
      client.send(
        JSON.stringify({
          message_type: "partial_transcript",
          text: "First transcript",
        })
      );

      await sleep(100);
      expect(onPartialTranscript).toHaveBeenCalledTimes(1);

      // Remove listener
      connection.off(RealtimeEvents.PARTIAL_TRANSCRIPT, onPartialTranscript);

      // Send another partial transcript - should NOT trigger callback
      client.send(
        JSON.stringify({
          message_type: "partial_transcript",
          text: "Second transcript",
        })
      );

      await sleep(100);
      expect(onPartialTranscript).toHaveBeenCalledTimes(1); // Still 1, not 2

      connection.close();
      server.close();
    });
  });

  describe("Mute / Unmute", () => {
    it("starts unmuted", () => {
      const connection = new RealtimeConnection(16000);

      expect(connection.isMuted).toBe(false);
    });

    it("mute() and unmute() throw for manual audio connections", () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      expect(() => connection.mute()).toThrow(
        "Cannot mute audio without an active microphone MediaStreamTrack"
      );
      expect(connection.isMuted).toBe(false);

      expect(() => connection.unmute()).toThrow(
        "Cannot unmute audio without an active microphone MediaStreamTrack"
      );
      expect(connection.isMuted).toBe(false);

      connection.close();
      server.close();
    });

    it("mute() disables and unmute() re-enables the microphone track", () => {
      const connection = new RealtimeConnection(16000);
      const mediaStreamTrack = { enabled: true } as MediaStreamTrack;
      connection._mediaStreamTrack = mediaStreamTrack;

      connection.mute();
      expect(connection.isMuted).toBe(true);
      expect(mediaStreamTrack.enabled).toBe(false);

      connection.unmute();
      expect(connection.isMuted).toBe(false);
      expect(mediaStreamTrack.enabled).toBe(true);
    });

    it("send() forwards manual audio after an unsupported mute attempt fails", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      const client = await clientPromise;
      const onMessageSend = vi.fn();
      client.on("message", onMessageSend);

      await sleep(100);

      expect(() => connection.mute()).toThrow(
        "Cannot mute audio without an active microphone MediaStreamTrack"
      );
      const onAudioStarted = vi.fn();
      connection.on(RealtimeEvents.AUDIO_STARTED, onAudioStarted);
      connection.send({ audioBase64: "dGVzdA==" });
      expect(onAudioStarted).not.toHaveBeenCalled();

      await sleep(100);
      expect(onMessageSend).toHaveBeenCalledTimes(1);

      connection.close();
      server.close();
    });
  });

  describe("Microphone Setup Injection", () => {
    beforeEach(() => {
      // Reset the injectable factory between tests
      setScribeMicrophoneSetup(null as never);
    });

    it("getScribeMicrophoneSetup() throws when no implementation is registered", () => {
      expect(() => getScribeMicrophoneSetup()).toThrow(
        "No Scribe microphone implementation registered"
      );
    });

    it("setScribeMicrophoneSetup() registers a custom implementation", () => {
      const mockSetup = vi.fn();
      setScribeMicrophoneSetup(mockSetup);
      expect(getScribeMicrophoneSetup()).toBe(mockSetup);
    });

    it.each([
      { when: "immediately", unmuteEarly: true },
      { when: "after the flush", unmuteEarly: false },
    ])("keeps commit order when unmuting $when", async ({ unmuteEarly }) => {
      const server = new Server(SCRIBE_WS_URL);
      const messages: unknown[] = [];
      server.on("connection", socket => {
        socket.on("message", data => messages.push(JSON.parse(data as string)));
      });
      const track = { enabled: true } as MediaStreamTrack;
      let sendAudio: (audio: string) => void;
      const flush = vi.fn<(done: () => void) => void>();
      setScribeMicrophoneSetup(async (_, onAudioData) => {
        sendAudio = onAudioData;
        return { mediaStreamTrack: track, cleanup: vi.fn(), flush };
      });
      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: {},
        previousText: "context",
        commitStrategy: CommitStrategy.MANUAL,
      });
      onTestFinished(() => {
        connection.close();
        server.close();
      });
      const started = vi.fn();
      connection.on(RealtimeEvents.AUDIO_STARTED, started);
      await vi.waitFor(() => expect(connection._mediaStreamTrack).toBe(track));

      connection.mute();
      connection.commit();
      const [acknowledgeFlush] = flush.mock.calls[0];

      if (unmuteEarly) connection.unmute();
      expect(track.enabled).toBe(unmuteEarly);

      // Buffered audio can still be in flight when the caller unmutes.
      sendAudio!("AQI=");
      acknowledgeFlush();
      if (!unmuteEarly) connection.unmute();
      sendAudio!("AwQ=");

      await vi.waitFor(() => expect(messages).toHaveLength(3));
      const chunk = { message_type: "input_audio_chunk", sample_rate: 16000 };
      expect(messages).toEqual([
        {
          ...chunk,
          audio_base_64: "AQI=",
          commit: false,
          previous_text: "context",
        },
        { ...chunk, audio_base_64: "", commit: true },
        { ...chunk, audio_base_64: "AwQ=", commit: false },
      ]);
      expect(started).toHaveBeenCalledOnce();
      expect(flush).toHaveBeenCalledOnce();
    });

    it("microphone mode calls the registered setup and wires audio data to connection.send()", async () => {
      const mockTrack = { enabled: true } as MediaStreamTrack;
      const cleanup = vi.fn();
      let capturedOnAudioData: ((base64: string) => void) | null = null;

      const mockSetup = vi.fn((_config, onAudioData) => {
        capturedOnAudioData = onAudioData;
        return Promise.resolve({
          mediaStreamTrack: mockTrack,
          cleanup,
        });
      });
      setScribeMicrophoneSetup(mockSetup);

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: {
          echoCancellation: true,
          noiseSuppression: false,
        },
      });
      const onAudioStarted = vi.fn();
      connection.on(RealtimeEvents.AUDIO_STARTED, onAudioStarted);

      const client = await clientPromise;
      const onMessage = vi.fn();
      client.on("message", onMessage);

      // Wait for the microphone setup to be called (happens on WebSocket open)
      await sleep(100);

      expect(mockSetup).toHaveBeenCalledTimes(1);
      expect(onAudioStarted).not.toHaveBeenCalled();
      expect(mockSetup).toHaveBeenCalledWith(
        {
          deviceId: undefined,
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: undefined,
          channelCount: undefined,
        },
        expect.any(Function)
      );

      // Simulate audio data from the microphone setup
      expect(capturedOnAudioData).not.toBeNull();
      capturedOnAudioData!("dGVzdA==");
      await sleep(50);

      expect(onMessage).toHaveBeenCalledTimes(1);
      const sentMessage = JSON.parse(onMessage.mock.calls[0][0] as string);
      expect(sentMessage.audio_base_64).toBe("dGVzdA==");
      expect(onAudioStarted).toHaveBeenCalledTimes(1);

      capturedOnAudioData!("c2Vjb25k");
      await sleep(50);
      expect(onMessage).toHaveBeenCalledTimes(2);
      expect(onAudioStarted).toHaveBeenCalledTimes(1);

      // Verify mute/unmute work via the injected track
      connection.mute();
      expect(mockTrack.enabled).toBe(false);
      connection.unmute();
      expect(mockTrack.enabled).toBe(true);

      connection.close();
      expect(cleanup).toHaveBeenCalledTimes(1);
      capturedOnAudioData!("bGF0ZQ==");
      expect(onAudioStarted).toHaveBeenCalledTimes(1);

      server.close();
    });

    it("sends previousText with the first microphone audio chunk only", async () => {
      let capturedOnAudioData: ((base64: string) => void) | null = null;
      setScribeMicrophoneSetup(
        vi.fn((_config, onAudioData) => {
          capturedOnAudioData = onAudioData;
          return Promise.resolve({
            mediaStreamTrack: { enabled: true } as MediaStreamTrack,
            cleanup: vi.fn(),
          });
        })
      );

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      onTestFinished(() => server.close());
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: {},
        previousText: "The quick brown fox",
      });
      onTestFinished(() => connection.close());

      const client = await clientPromise;
      const onMessage = vi.fn();
      client.on("message", onMessage);
      await sleep(100);

      capturedOnAudioData!("Zmlyc3Q=");
      capturedOnAudioData!("c2Vjb25k");
      await sleep(50);

      const [first, second] = onMessage.mock.calls.map(([message]) =>
        JSON.parse(message as string)
      );
      expect(first.previous_text).toBe("The quick brown fox");
      expect(second).not.toHaveProperty("previous_text");
    });

    it("closes the connection when microphone setup fails", async () => {
      setScribeMicrophoneSetup(
        vi.fn(() => Promise.reject(new Error("Permission denied")))
      );

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      onTestFinished(() => server.close());
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: {},
      });

      const onError = vi.fn();
      const onClose = vi.fn();
      connection.on(RealtimeEvents.ERROR, onError);
      connection.on(RealtimeEvents.CLOSE, onClose);

      await clientPromise;
      await sleep(100);

      expect(onError).toHaveBeenCalledTimes(1);

      // Without a microphone the session can only ever be silent, so the
      // socket must not be left open holding it.
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("forwards workletPaths.scribeAudioProcessor to the registered microphone setup", async () => {
      const mockTrack = { enabled: true } as MediaStreamTrack;
      const cleanup = vi.fn();

      const mockSetup = vi.fn((_config, _onAudioData) =>
        Promise.resolve({ mediaStreamTrack: mockTrack, cleanup })
      );
      setScribeMicrophoneSetup(mockSetup);

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      onTestFinished(() => server.close());

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: {
          workletPaths: {
            scribeAudioProcessor:
              "/vendor/elevenlabs/scribe-audio-processor.js",
          },
        },
      });
      onTestFinished(() => connection.close());

      await sleep(100);

      expect(mockSetup).toHaveBeenCalledWith(
        expect.objectContaining({
          workletPaths: {
            scribeAudioProcessor:
              "/vendor/elevenlabs/scribe-audio-processor.js",
          },
        }),
        expect.any(Function)
      );
    });

    it("releases the microphone when close() races the async mic setup", async () => {
      const mockTrack = { enabled: true } as MediaStreamTrack;
      const cleanup = vi.fn();
      let capturedOnAudioData: ((base64: string) => void) | null = null;
      let resolveSetup: (() => void) | null = null;

      const mockSetup = vi.fn((_config, onAudioData) => {
        capturedOnAudioData = onAudioData;
        return new Promise<{
          mediaStreamTrack: MediaStreamTrack;
          cleanup: () => void;
        }>(resolve => {
          resolveSetup = () =>
            resolve({ mediaStreamTrack: mockTrack, cleanup });
        });
      });
      setScribeMicrophoneSetup(mockSetup);

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: { echoCancellation: true },
      });

      const client = await clientPromise;
      const onMessage = vi.fn();
      client.on("message", onMessage);

      // Mic setup has started (on socket open) but has not resolved yet.
      await sleep(100);
      expect(mockSetup).toHaveBeenCalledTimes(1);
      expect(resolveSetup).not.toBeNull();

      // User releases before the mic pipeline is wired up.
      connection.close();

      // The pipeline finishes resolving afterwards.
      resolveSetup!();
      await sleep(50);

      // Cleanup runs immediately even though close() ran before it was assigned.
      expect(cleanup).toHaveBeenCalledTimes(1);

      // A late audio frame is dropped rather than sent on the closed socket,
      // and does not throw "WebSocket is not connected".
      expect(capturedOnAudioData).not.toBeNull();
      expect(() => capturedOnAudioData!("dGVzdA==")).not.toThrow();
      await sleep(50);
      expect(onMessage).not.toHaveBeenCalled();

      server.close();
    });

    it("releases the microphone when the server closes the socket", async () => {
      const mockTrack = { enabled: true } as MediaStreamTrack;
      const cleanup = vi.fn();
      const flush = vi.fn<(done: () => void) => void>();

      const mockSetup = vi.fn((_config, _onAudioData) =>
        Promise.resolve({ mediaStreamTrack: mockTrack, cleanup, flush })
      );
      setScribeMicrophoneSetup(mockSetup);

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      onTestFinished(() => server.close());
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: { echoCancellation: true },
      });

      const client = await clientPromise;
      const onClose = vi.fn();
      connection.on(RealtimeEvents.CLOSE, onClose);

      await sleep(100);
      expect(cleanup).not.toHaveBeenCalled();

      // The server drops the connection while the worklet flush is pending.
      connection.commit();
      client.close();
      await sleep(100);

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(cleanup).toHaveBeenCalledTimes(1);
      expect(flush).toHaveBeenCalledOnce();
      const send = vi.spyOn(connection, "send");
      flush.mock.calls[0][0]();
      expect(send).not.toHaveBeenCalled();
    });

    it("does not emit an error when close() aborts a still-connecting socket", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });

      const onError = vi.fn();
      const onClose = vi.fn();
      connection.on(RealtimeEvents.ERROR, onError);
      connection.on(RealtimeEvents.CLOSE, onClose);

      // Release immediately, before the handshake completes.
      connection.close();
      await sleep(100);

      expect(onError).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalledTimes(1);

      server.close();
    });

    it("emits an error instead of rejecting when microphone setup fails", async () => {
      const setupError = new Error("microphone permission denied");
      setScribeMicrophoneSetup(() => Promise.reject(setupError));

      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        microphone: { echoCancellation: true },
      });

      const onError = vi.fn();
      connection.on(RealtimeEvents.ERROR, onError);

      await clientPromise;
      await sleep(100);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith({
        message_type: "error",
        error: setupError.message,
      });

      connection.close();
      server.close();
    });
  });

  describe("Full Transcription Flow", () => {
    it("handles complete transcription flow with multiple events", async () => {
      const server = new Server(
        "wss://api.elevenlabs.io/v1/speech-to-text/realtime?model_id=scribe_v2_realtime&token=sutkn_123"
      );
      const clientPromise = new Promise<Client>((resolve, reject) => {
        server.on("connection", socket => resolve(socket));
        server.on("error", reject);
        setTimeout(() => reject(new Error("timeout")), 5000);
      });

      const onSessionStarted = vi.fn();
      const onPartialTranscript = vi.fn();
      const onFinalTranscript = vi.fn();
      const transcripts: string[] = [];

      const connection = Scribe.connect({
        token: TEST_TOKEN,
        modelId: TEST_MODEL_ID,
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        commitStrategy: CommitStrategy.MANUAL,
      });

      connection.on(RealtimeEvents.SESSION_STARTED, onSessionStarted);
      connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, data => {
        onPartialTranscript(data);
        transcripts.push(data.text);
      });
      connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, data => {
        onFinalTranscript(data);
        transcripts.push(data.text);
      });

      const client = await clientPromise;
      const onMessageSend = vi.fn();
      client.on("message", onMessageSend);

      await sleep(100);

      // Server sends session_started
      client.send(
        JSON.stringify({
          message_type: "session_started",
          session_id: TEST_SESSION_ID,
        })
      );

      await sleep(50);

      // Client sends audio chunks
      connection.send({ audioBase64: "Y2h1bmsx" });
      await sleep(50);

      // Server sends partial transcript
      client.send(
        JSON.stringify({
          message_type: "partial_transcript",
          text: "Hello",
        })
      );

      await sleep(50);

      // Client sends more audio
      connection.send({ audioBase64: "Y2h1bmsz" });
      await sleep(50);

      // Server sends another partial transcript
      client.send(
        JSON.stringify({
          message_type: "partial_transcript",
          text: "Hello world",
        })
      );

      await sleep(50);

      // Client commits
      connection.commit();
      await sleep(50);

      // Server sends final transcript
      client.send(
        JSON.stringify({
          message_type: "committed_transcript",
          text: "Hello world!",
        })
      );

      await sleep(50);

      // Verify the flow
      expect(onSessionStarted).toHaveBeenCalledTimes(1);
      expect(onPartialTranscript).toHaveBeenCalledTimes(2);
      expect(onFinalTranscript).toHaveBeenCalledTimes(1);
      expect(transcripts).toEqual(["Hello", "Hello world", "Hello world!"]);

      connection.close();
      server.close();
    });
  });
});

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
