import { renderHook, act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AudioFormat, RealtimeEvents, Scribe } from "@elevenlabs/client";
import type { DetectedEntity, RealtimeConnection } from "@elevenlabs/client";
import { useScribe } from "./scribe.js";
import type { ScribeHookOptions } from "./scribe.js";

vi.mock("@elevenlabs/client", async importOriginal => {
  const actual = await importOriginal<typeof import("@elevenlabs/client")>();
  return {
    ...actual,
    Scribe: {
      connect: vi.fn(),
    },
  };
});

function createMockConnection(): RealtimeConnection {
  return {
    on: vi.fn(),
    close: vi.fn(),
    send: vi.fn(),
    commit: vi.fn(),
  } as unknown as RealtimeConnection;
}

function handlerFor(connection: RealtimeConnection, event: RealtimeEvents) {
  return vi
    .mocked(connection.on)
    .mock.calls.find(([registered]) => registered === event)?.[1] as
    | ((data?: unknown) => void)
    | undefined;
}

describe("useScribe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Scribe.connect).mockReturnValue(createMockConnection());
  });

  it("passes constrained microphone device IDs through to the client", async () => {
    const deviceId = { exact: "selected-microphone-id" };

    const { result } = renderHook(() => useScribe());

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {
          deviceId,
        },
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        microphone: expect.objectContaining({
          deviceId,
        }),
      })
    );
  });

  it("passes language detection through to the client", async () => {
    const { result } = renderHook(() =>
      useScribe({ includeLanguageDetection: true })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        includeLanguageDetection: true,
      })
    );
  });

  it("passes secondaryLanguages through to the client", async () => {
    const { result } = renderHook(() =>
      useScribe({ languageCode: "da", secondaryLanguages: ["en"] })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {},
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        languageCode: "da",
        secondaryLanguages: ["en"],
      })
    );
  });

  it("passes secondaryLanguages given to connect() through to the client", async () => {
    const { result } = renderHook(() => useScribe({ languageCode: "da" }));

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        secondaryLanguages: ["en", "sv"],
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        secondaryLanguages: ["en", "sv"],
      })
    );
  });

  it("lets connect() replace the hook-level secondaryLanguages", async () => {
    const { result } = renderHook(() =>
      useScribe({ secondaryLanguages: ["en"] })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {},
        secondaryLanguages: [],
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        secondaryLanguages: [],
      })
    );
  });

  it("passes filterBackgroundAudio through to the client", async () => {
    const { result } = renderHook(() =>
      useScribe({ filterBackgroundAudio: true })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {},
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        filterBackgroundAudio: true,
      })
    );
  });

  it("passes previousText through to the client in microphone mode", async () => {
    const { result } = renderHook(() =>
      useScribe({ previousText: "The quick brown fox" })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {},
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        previousText: "The quick brown fox",
      })
    );
  });

  it("passes enableLogging through to the client", async () => {
    const { result } = renderHook(() => useScribe({ enableLogging: false }));

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        enableLogging: false,
      })
    );
  });

  it("lets connect() disable logging for a session enabled at the hook level", async () => {
    const { result } = renderHook(() => useScribe({ enableLogging: true }));

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {},
        enableLogging: false,
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        enableLogging: false,
      })
    );
  });

  it("passes transcriptEdit through to the client", async () => {
    const { result } = renderHook(() =>
      useScribe({
        transcriptEdit: "Write all dates in ISO 8601 format (YYYY-MM-DD)",
      })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        transcriptEdit: "Write all dates in ISO 8601 format (YYYY-MM-DD)",
      })
    );
  });

  describe("transcript editing", () => {
    it("attaches edited_transcript to the matching committed segment", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);

      const onEditedTranscript = vi.fn();
      const { result } = renderHook(() =>
        useScribe({
          transcriptEdit: "Write all dates in ISO 8601 format (YYYY-MM-DD)",
          onEditedTranscript,
        })
      );

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          microphone: {},
        });
      });

      const committed = {
        message_type: "committed_transcript",
        text: "our next meeting is on the twelfth of July twenty twenty-six",
      };
      const edited = {
        message_type: "edited_transcript",
        text: committed.text,
        edited_text: "our next meeting is on 2026-07-12",
      };

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.COMMITTED_TRANSCRIPT
        )?.(committed);
      });
      expect(
        result.current.committedTranscripts[0]?.editedText
      ).toBeUndefined();

      act(() => {
        handlerFor(connection, RealtimeEvents.EDITED_TRANSCRIPT)?.(edited);
      });

      expect(result.current.committedTranscripts).toHaveLength(1);
      expect(result.current.committedTranscripts[0]?.editedText).toBe(
        edited.edited_text
      );
      expect(onEditedTranscript).toHaveBeenCalledWith(edited);
    });
  });

  it("passes entityRedaction and entityRedactionMode through to the client", async () => {
    const { result } = renderHook(() =>
      useScribe({
        entityRedaction: ["pii", "email_address"],
        entityRedactionMode: "entity_type",
      })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        entityRedaction: ["pii", "email_address"],
        entityRedactionMode: "entity_type",
      })
    );
  });

  describe("entity redaction", () => {
    it("attaches redacted_transcript to the matching committed segment", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);

      const onRedactedTranscript = vi.fn();
      const { result } = renderHook(() =>
        useScribe({ entityRedaction: "all", onRedactedTranscript })
      );

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          microphone: {},
        });
      });

      const committed = {
        message_type: "committed_transcript",
        text: "John Smith will call you back",
      };
      const redacted = {
        message_type: "redacted_transcript",
        text: committed.text,
        redacted_text: "{NAME_0} will call you back",
      };

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.COMMITTED_TRANSCRIPT
        )?.(committed);
      });
      expect(
        result.current.committedTranscripts[0]?.redactedText
      ).toBeUndefined();

      act(() => {
        handlerFor(connection, RealtimeEvents.REDACTED_TRANSCRIPT)?.(redacted);
      });

      expect(result.current.committedTranscripts).toHaveLength(1);
      expect(result.current.committedTranscripts[0]?.text).toBe(committed.text);
      expect(result.current.committedTranscripts[0]?.redactedText).toBe(
        redacted.redacted_text
      );
      expect(onRedactedTranscript).toHaveBeenCalledWith(redacted);

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS
        )?.({
          message_type: "committed_transcript_with_timestamps",
          text: committed.text,
          words: [],
        });
      });

      expect(result.current.committedTranscripts).toHaveLength(2);
      expect(result.current.committedTranscripts[1]?.redactedText).toBe(
        redacted.redacted_text
      );
    });

    it("pairs redactions of repeated text with their own segments", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);

      const { result } = renderHook(() =>
        useScribe({ entityRedaction: "all" })
      );

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          microphone: {},
        });
      });

      const text = "Call John";
      const fire = (event: RealtimeEvents, payload: object) =>
        act(() => {
          handlerFor(connection, event)?.(payload);
        });

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, {
        message_type: "committed_transcript",
        text,
      });
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, {
        message_type: "committed_transcript",
        text,
      });
      fire(RealtimeEvents.REDACTED_TRANSCRIPT, {
        message_type: "redacted_transcript",
        text,
        redacted_text: "Call {NAME_0}",
      });
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, {
        message_type: "committed_transcript_with_timestamps",
        text,
        words: [],
      });
      fire(RealtimeEvents.REDACTED_TRANSCRIPT, {
        message_type: "redacted_transcript",
        text,
        redacted_text: "Call {NAME_1}",
      });
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, {
        message_type: "committed_transcript_with_timestamps",
        text,
        words: [],
      });

      expect(
        result.current.committedTranscripts.map(segment => segment.redactedText)
      ).toEqual([
        "Call {NAME_0}",
        "Call {NAME_1}",
        "Call {NAME_0}",
        "Call {NAME_1}",
      ]);
    });
  });

  it("passes entityDetection through to the client", async () => {
    const { result } = renderHook(() => useScribe({ entityDetection: "pii" }));

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        microphone: {},
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({ entityDetection: "pii" })
    );
  });

  it("lets connect() replace the hook-level entityDetection", async () => {
    const { result } = renderHook(() => useScribe({ entityDetection: "all" }));

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v2_realtime",
        audioFormat: AudioFormat.PCM_16000,
        sampleRate: 16000,
        entityDetection: ["pii", "email_address"],
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({ entityDetection: ["pii", "email_address"] })
    );
  });

  describe("entity detection", () => {
    const text = "Call John";
    const john = {
      text: "John",
      entity_type: "name",
      start_char: 5,
      end_char: 9,
    };
    const committed = { message_type: "committed_transcript", text };
    const timestamped = {
      message_type: "committed_transcript_with_timestamps",
      text,
      words: [],
    };
    const detected = (entities: DetectedEntity[]) => ({
      message_type: "committed_transcript_entities",
      text,
      entities,
    });

    async function connectWith(options: ScribeHookOptions) {
      const { result } = renderHook(() => useScribe(options));
      const open = async () => {
        const connection = createMockConnection();
        vi.mocked(Scribe.connect).mockReturnValue(connection);
        await act(async () => {
          await result.current.connect({
            token: "test-token",
            modelId: "scribe_v2_realtime",
            microphone: {},
          });
        });
        return (event: RealtimeEvents, payload: object) =>
          act(() => {
            handlerFor(connection, event)?.(payload);
          });
      };
      const reconnect = () => {
        act(() => result.current.disconnect());
        return open();
      };
      return { result, fire: await open(), reconnect };
    }

    it("attaches committed_transcript_entities to the matching committed segment", async () => {
      const onCommittedTranscriptEntities = vi.fn();
      const { result, fire } = await connectWith({
        entityDetection: "all",
        onCommittedTranscriptEntities,
      });

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, {
        ...committed,
        text: "See you",
      });
      expect(result.current.committedTranscripts[0]).not.toHaveProperty(
        "entities"
      );

      const message = detected([john]);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, message);

      expect(
        result.current.committedTranscripts.map(segment => segment.entities)
      ).toEqual([[john], undefined]);
      expect(onCommittedTranscriptEntities).toHaveBeenCalledTimes(1);
      expect(onCommittedTranscriptEntities).toHaveBeenCalledWith(message);
    });

    it.each([
      { order: "before", events: ["entities", "timestamps"] },
      { order: "after", events: ["timestamps", "entities"] },
    ])(
      "attaches entities to the timestamped segment when they arrive $order it",
      async ({ events }) => {
        const { result, fire } = await connectWith({
          entityDetection: "all",
          includeTimestamps: true,
        });

        fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
        for (const event of events) {
          if (event === "entities") {
            fire(
              RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES,
              detected([john])
            );
          } else {
            fire(
              RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS,
              timestamped
            );
          }
        }

        expect(result.current.committedTranscripts).toEqual([
          expect.objectContaining({ text, entities: [john] }),
          expect.objectContaining({ text, words: [], entities: [john] }),
        ]);
      }
    );

    it("pairs entities of repeated text with their own segments", async () => {
      const { result, fire } = await connectWith({ entityDetection: "all" });

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([]));
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, timestamped);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([john]));
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, timestamped);

      expect(
        result.current.committedTranscripts.map(segment => segment.entities)
      ).toEqual([[], [john], [], [john]]);
    });

    it("keeps entities and redacted text on the same segment", async () => {
      const { result, fire } = await connectWith({
        entityDetection: "all",
        entityRedaction: "all",
      });

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([john]));
      fire(RealtimeEvents.REDACTED_TRANSCRIPT, {
        message_type: "redacted_transcript",
        text,
        redacted_text: "Call {NAME_0}",
      });
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, timestamped);

      const attached = { entities: [john], redactedText: "Call {NAME_0}" };
      expect(result.current.committedTranscripts).toEqual([
        expect.objectContaining(attached),
        expect.objectContaining({ ...attached, words: [] }),
      ]);
    });

    it("attaches results after a reconnect to the new session's segments", async () => {
      const { result, fire, reconnect } = await connectWith({
        entityDetection: "all",
        entityRedaction: "all",
        includeTimestamps: true,
      });
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, timestamped);
      const earlier = result.current.committedTranscripts;

      const fireNew = await reconnect();
      fireNew(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fireNew(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([john]));
      fireNew(RealtimeEvents.REDACTED_TRANSCRIPT, {
        message_type: "redacted_transcript",
        text,
        redacted_text: "Call {NAME_0}",
      });
      fireNew(RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS, timestamped);

      const attached = { entities: [john], redactedText: "Call {NAME_0}" };
      expect(result.current.committedTranscripts).toEqual([
        ...earlier,
        expect.objectContaining(attached),
        expect.objectContaining({ ...attached, words: [] }),
      ]);
    });

    it("ignores entities from a connection that has been replaced", async () => {
      const onCommittedTranscriptEntities = vi.fn();
      const { result, fire, reconnect } = await connectWith({
        entityDetection: "all",
        onCommittedTranscriptEntities,
      });
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);

      const fireNew = await reconnect();
      fireNew(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([]));
      fireNew(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([john]));

      expect(
        result.current.committedTranscripts.map(segment => segment.entities)
      ).toEqual([undefined, [john]]);
      expect(onCommittedTranscriptEntities).toHaveBeenCalledTimes(1);
    });

    it("does not attach entities of a cleared segment to a later one", async () => {
      const { result, fire } = await connectWith({ entityDetection: "all" });

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      act(() => result.current.clearTranscripts());
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([]));
      expect(result.current.committedTranscripts[0]).not.toHaveProperty(
        "entities"
      );

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([john]));
      expect(
        result.current.committedTranscripts.map(segment => segment.entities)
      ).toEqual([[john]]);
    });

    it("adds no segment for entities without a matching transcript", async () => {
      const onCommittedTranscriptEntities = vi.fn();
      const { result, fire } = await connectWith({
        entityDetection: "all",
        onCommittedTranscriptEntities,
      });

      fire(RealtimeEvents.COMMITTED_TRANSCRIPT, committed);
      act(() => result.current.clearTranscripts());
      fire(RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES, detected([john]));

      expect(result.current.committedTranscripts).toEqual([]);
      expect(onCommittedTranscriptEntities).toHaveBeenCalledTimes(1);
    });
  });

  it("passes diarize and inferSpeakerNames through to the client", async () => {
    const { result } = renderHook(() =>
      useScribe({ diarize: true, inferSpeakerNames: true })
    );

    await act(async () => {
      await result.current.connect({
        token: "test-token",
        modelId: "scribe_v3_live",
        microphone: {},
      });
    });

    expect(Scribe.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        diarize: true,
        inferSpeakerNames: true,
      })
    );
  });

  describe("diarization", () => {
    it("forwards speaker events from the current connection only", async () => {
      const replaced = createMockConnection();
      const current = createMockConnection();
      vi.mocked(Scribe.connect)
        .mockReturnValueOnce(replaced)
        .mockReturnValueOnce(current);

      const onDiarizedTranscript = vi.fn();
      const onSpeakersMerged = vi.fn();
      const onSpeakerNames = vi.fn();
      const { result } = renderHook(() =>
        useScribe({
          diarize: true,
          inferSpeakerNames: true,
          onDiarizedTranscript,
          onSpeakersMerged,
          onSpeakerNames,
        })
      );

      const session = {
        token: "test-token",
        modelId: "scribe_v3_live",
        microphone: {},
      };
      await act(async () => {
        await result.current.connect(session);
      });
      act(() => {
        result.current.disconnect();
      });
      await act(async () => {
        await result.current.connect(session);
      });

      const diarized = {
        message_type: "diarized_transcript",
        segment_index: 0,
        text: "Hello",
        words: [
          {
            text: "Hello",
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

      act(() => {
        for (const connection of [replaced, current]) {
          handlerFor(
            connection,
            RealtimeEvents.DIARIZED_TRANSCRIPT
          )?.(diarized);
          handlerFor(connection, RealtimeEvents.SPEAKERS_MERGED)?.(merged);
          handlerFor(connection, RealtimeEvents.SPEAKER_NAMES)?.(names);
        }
      });

      expect(onDiarizedTranscript).toHaveBeenCalledTimes(1);
      expect(onDiarizedTranscript).toHaveBeenCalledWith(diarized);
      expect(onSpeakersMerged).toHaveBeenCalledTimes(1);
      expect(onSpeakersMerged).toHaveBeenCalledWith(merged);
      expect(onSpeakerNames).toHaveBeenCalledTimes(1);
      expect(onSpeakerNames).toHaveBeenCalledWith(names);
    });
  });

  describe("connected status", () => {
    const SESSION_STARTED = { message_type: "session_started" };

    it("waits for the first microphone audio before reporting connected", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);
      const { result } = renderHook(() => useScribe());

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          microphone: {},
        });
      });

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.SESSION_STARTED
        )?.(SESSION_STARTED);
      });
      expect(result.current.status).toBe("connecting");
      expect(result.current.isConnected).toBe(false);

      act(() => {
        handlerFor(connection, RealtimeEvents.AUDIO_STARTED)?.();
      });
      expect(result.current.status).toBe("connected");
      expect(result.current.isConnected).toBe(true);
    });

    it("waits for the session when microphone audio starts first", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);
      const { result } = renderHook(() => useScribe());

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          microphone: {},
        });
      });

      act(() => {
        handlerFor(connection, RealtimeEvents.AUDIO_STARTED)?.();
      });
      expect(result.current.status).toBe("connecting");

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.SESSION_STARTED
        )?.(SESSION_STARTED);
      });
      expect(result.current.status).toBe("connected");
    });

    it("does not leave the error state when microphone audio starts", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);
      const { result } = renderHook(() => useScribe());

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          microphone: {},
        });
      });

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.SESSION_STARTED
        )?.(SESSION_STARTED);
        handlerFor(
          connection,
          RealtimeEvents.AUTH_ERROR
        )?.({
          error: "Invalid token",
        });
        handlerFor(connection, RealtimeEvents.AUDIO_STARTED)?.();
      });
      expect(result.current.status).toBe("error");
    });

    it("reports connected on session start in manual audio mode", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);
      const { result } = renderHook(() => useScribe());

      await act(async () => {
        await result.current.connect({
          token: "test-token",
          modelId: "scribe_v2_realtime",
          audioFormat: AudioFormat.PCM_16000,
          sampleRate: 16000,
        });
      });

      expect(
        handlerFor(connection, RealtimeEvents.AUDIO_STARTED)
      ).toBeUndefined();

      act(() => {
        handlerFor(
          connection,
          RealtimeEvents.SESSION_STARTED
        )?.(SESSION_STARTED);
      });
      expect(result.current.status).toBe("connected");
    });
  });

  describe("close handling", () => {
    const SESSION = {
      token: "test-token",
      modelId: "scribe_v2_realtime",
      microphone: {},
    };

    function closeHandlerFor(connection: RealtimeConnection) {
      return vi
        .mocked(connection.on)
        .mock.calls.find(([event]) => event === RealtimeEvents.CLOSE)?.[1] as
        | (() => void)
        | undefined;
    }

    it("ignores a close from a connection that has been replaced", async () => {
      const first = createMockConnection();
      const second = createMockConnection();
      vi.mocked(Scribe.connect)
        .mockReturnValueOnce(first)
        .mockReturnValueOnce(second);

      const onDisconnect = vi.fn();
      const { result } = renderHook(() => useScribe({ onDisconnect }));

      await act(async () => {
        await result.current.connect(SESSION);
      });
      act(() => {
        result.current.disconnect();
      });
      await act(async () => {
        await result.current.connect(SESSION);
      });

      expect(Scribe.connect).toHaveBeenCalledTimes(2);

      // The replaced socket only closes now. It must not tear down the
      // session that took its place.
      act(() => {
        closeHandlerFor(first)?.();
      });

      expect(onDisconnect).not.toHaveBeenCalled();
      expect(result.current.status).not.toBe("disconnected");
    });

    it("still reports a close for the current connection after disconnect()", async () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReturnValue(connection);

      const onDisconnect = vi.fn();
      const { result } = renderHook(() => useScribe({ onDisconnect }));

      await act(async () => {
        await result.current.connect(SESSION);
      });

      // disconnect() releases the ref before the socket's close arrives, so
      // the close still belongs to this session.
      act(() => {
        result.current.disconnect();
      });
      act(() => {
        closeHandlerFor(connection)?.();
      });

      expect(onDisconnect).toHaveBeenCalledTimes(1);
      expect(result.current.status).toBe("disconnected");
    });
  });

  describe("autoConnect", () => {
    const options = {
      token: "test-token",
      modelId: "scribe_v2_realtime",
      audioFormat: AudioFormat.PCM_16000,
      sampleRate: 16000,
      autoConnect: true,
    };

    it("finishes with the replacement connection under React StrictMode", () => {
      const first = createMockConnection();
      const second = createMockConnection();
      vi.mocked(Scribe.connect).mockReset();
      vi.mocked(Scribe.connect)
        .mockReturnValueOnce(first)
        .mockReturnValueOnce(second);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      const { result } = renderHook(() => useScribe(options), {
        reactStrictMode: true,
      });

      // StrictMode runs the mount effect, its cleanup, then the effect again.
      // The aborted socket is closed, and the remount opens a replacement.
      expect(first.close).toHaveBeenCalledTimes(1);
      expect(second.close).not.toHaveBeenCalled();
      expect(Scribe.connect).toHaveBeenCalledTimes(2);
      expect(result.current.getConnection()).toBe(second);
      // The mock never emits SESSION_STARTED, so connecting is the settled status.
      expect(result.current.status).toBe("connecting");
      expect(warn).not.toHaveBeenCalledWith("Already connected");

      // A late close, error, or transcript from the aborted socket must not
      // clobber the replacement session.
      act(() => {
        handlerFor(first, RealtimeEvents.CLOSE)?.();
        handlerFor(first, RealtimeEvents.ERROR)?.({ error: "socket aborted" });
        handlerFor(
          first,
          RealtimeEvents.SESSION_STARTED
        )?.({
          message_type: "session_started",
        });
        handlerFor(
          first,
          RealtimeEvents.PARTIAL_TRANSCRIPT
        )?.({
          text: "from the aborted socket",
        });
      });

      expect(result.current.getConnection()).toBe(second);
      expect(result.current.status).toBe("connecting");
      expect(result.current.error).toBeNull();
      expect(result.current.partialTranscript).toBe("");
      expect(warn).not.toHaveBeenCalledWith("Already connected");
      warn.mockRestore();
    });

    it("connects once without StrictMode and does not close during mount", () => {
      const connection = createMockConnection();
      vi.mocked(Scribe.connect).mockReset();
      vi.mocked(Scribe.connect).mockReturnValue(connection);
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      const { result } = renderHook(() => useScribe(options));

      expect(Scribe.connect).toHaveBeenCalledTimes(1);
      expect(connection.close).not.toHaveBeenCalled();
      expect(result.current.getConnection()).toBe(connection);
      expect(result.current.status).toBe("connecting");
      expect(warn).not.toHaveBeenCalledWith("Already connected");
      warn.mockRestore();
    });
  });
});
