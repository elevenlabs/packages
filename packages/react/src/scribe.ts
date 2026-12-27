import { useEffect, useRef, useState, useCallback } from "react";
import { Scribe, RealtimeEvents } from "@elevenlabs/client";
import type {
  RealtimeConnection,
  AudioOptions,
  MicrophoneOptions,
  AudioFormat,
  CommitStrategy,
  DetectedEntity,
  EntityDetectionOption,
  EntityRedactionMode,
  PartialTranscriptMessage,
  CommittedTranscriptMessage,
  CommittedTranscriptWithTimestampsMessage,
  CommittedTranscriptEntitiesMessage,
  EditedTranscriptMessage,
  RedactedTranscriptMessage,
  DiarizedTranscriptMessage,
  SpeakersMergedMessage,
  SpeakerNamesMessage,
  ScribeErrorMessage,
  ScribeAuthErrorMessage,
  ScribeQuotaExceededErrorMessage,
  ScribeCommitThrottledErrorMessage,
  ScribeTranscriberErrorMessage,
  ScribeUnacceptedTermsErrorMessage,
  ScribeRateLimitedErrorMessage,
  ScribeInputErrorMessage,
  ScribeQueueOverflowErrorMessage,
  ScribeResourceExhaustedErrorMessage,
  ScribeSessionTimeLimitExceededErrorMessage,
  ScribeChunkSizeExceededErrorMessage,
  ScribeInsufficientAudioActivityErrorMessage,
} from "@elevenlabs/client";

// ============= Types =============

export type ScribeStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "transcribing"
  | "error";

export interface WordTimestampCharacter {
  /** The character that was transcribed */
  text: string;
  /** Start time in seconds */
  start?: number;
  /** End time in seconds */
  end?: number;
}

export interface WordTimestamp {
  /** The word or sound that was transcribed */
  text?: string;
  /** Start time in seconds */
  start?: number | null;
  /** End time in seconds */
  end?: number | null;
  /** `"audio_event"` covers non-word sounds such as laughter or footsteps */
  type?: "word" | "spacing" | "audio_event";
  speaker_id?: string | null;
  logprob?: number;
  characters?: WordTimestampCharacter[] | null;
  /** The channel this word was spoken on (for multichannel audio). Null for single-channel transcriptions. */
  channel_index?: number | null;
}

export interface TranscriptSegment {
  id: string;
  text: string;
  timestamp: number;
  isFinal: boolean;
  /** Detected language code (only present when includeLanguageDetection is enabled) */
  languageCode?: string;
  /** Word-level timestamps (only present when includeTimestamps is enabled) */
  words?: WordTimestamp[];
  /** Edited transcript text (only present when transcriptEdit is set and the edit has arrived) */
  editedText?: string;
  /** Redacted transcript text (only present when entityRedaction is set and the redaction has arrived) */
  redactedText?: string;
  /** Detected entities, empty when none were found (only present when entityDetection is set and the detection has arrived) */
  entities?: DetectedEntity[];
}

export interface ScribeCallbacks {
  onSessionStarted?: () => void;
  onPartialTranscript?: (data: {
    text: string;
    words?: WordTimestamp[];
  }) => void;
  onCommittedTranscript?: (data: {
    text: string;
    segment_index?: number;
  }) => void;
  onCommittedTranscriptWithTimestamps?: (data: {
    text: string;
    language_code?: string;
    words?: WordTimestamp[];
  }) => void;
  /** Called with the edited version of a committed transcript (only when transcriptEdit is set) */
  onEditedTranscript?: (data: { text: string; edited_text: string }) => void;
  /** Called with the redacted version of a committed transcript (only when entityRedaction is set) */
  onRedactedTranscript?: (data: {
    text: string;
    redacted_text: string;
  }) => void;
  /** Called with the entities detected in a committed transcript, empty when none were found (only when entityDetection is set) */
  onCommittedTranscriptEntities?: (data: {
    text: string;
    entities: DetectedEntity[];
  }) => void;
  /** Called with the words of a committed transcript and their final speakers (only when diarize is set) */
  onDiarizedTranscript?: (data: {
    segment_index: number;
    text: string;
    words: WordTimestamp[];
  }) => void;
  /** Called when two speaker IDs turn out to be the same person: earlier uses of `from_speaker_id` are `to_speaker_id` (only when diarize is set) */
  onSpeakersMerged?: (data: {
    from_speaker_id: string;
    to_speaker_id: string;
  }) => void;
  /** Called with all inferred speaker names, keyed by speaker ID, each time they change (only when inferSpeakerNames is set) */
  onSpeakerNames?: (data: { speaker_names: Record<string, string> }) => void;
  /** Called for any error (also called when specific error callbacks fire) */
  onError?: (error: Error | Event) => void;
  onAuthError?: (data: { error: string }) => void;
  onQuotaExceededError?: (data: { error: string }) => void;
  onCommitThrottledError?: (data: { error: string }) => void;
  onTranscriberError?: (data: { error: string }) => void;
  onUnacceptedTermsError?: (data: { error: string }) => void;
  onRateLimitedError?: (data: { error: string }) => void;
  onInputError?: (data: { error: string }) => void;
  onQueueOverflowError?: (data: { error: string }) => void;
  onResourceExhaustedError?: (data: { error: string }) => void;
  onSessionTimeLimitExceededError?: (data: { error: string }) => void;
  onChunkSizeExceededError?: (data: { error: string }) => void;
  onInsufficientAudioActivityError?: (data: { error: string }) => void;

  onConnect?: () => void;
  onDisconnect?: () => void;
}

export interface ScribeHookOptions extends ScribeCallbacks {
  // Connection options
  token?: string;
  modelId?: string;
  baseUri?: string;

  // VAD options
  commitStrategy?: CommitStrategy;
  vadSilenceThresholdSecs?: number;
  vadThreshold?: number;
  minSpeechDurationMs?: number;
  minSilenceDurationMs?: number;
  languageCode?: string;
  /**
   * Additional ISO-639-1 or ISO-639-3 language codes that may be present in the audio.
   * Providing them makes language identification more reliable by only focusing on a
   * certain set of languages.
   */
  secondaryLanguages?: string[];

  // Microphone options (for automatic microphone mode)
  microphone?: MicrophoneOptions["microphone"];
  /**
   * Text preceding the audio, such as existing document content, used as context
   * for casing, punctuation and sentence continuation. Sent with the first
   * microphone audio chunk.
   */
  previousText?: string;

  // Manual audio options
  audioFormat?: AudioFormat;
  sampleRate?: number;

  // Auto-connect on mount
  autoConnect?: boolean;

  // Include timestamps
  includeTimestamps?: boolean;
  /** Include detected language information in transcription results */
  includeLanguageDetection?: boolean;

  // Keyterms and verbatim control
  keyterms?: string[];
  noVerbatim?: boolean;

  /**
   * Add words to the partial transcripts passed to `onPartialTranscript`, each with a speaker
   * ID that is null until the speaker is identified, and deliver each committed transcript's
   * words with their final speakers through `onDiarizedTranscript`. Merged speaker IDs are
   * reported through `onSpeakersMerged`. Only supported by `scribe_v3_live`. Cannot be
   * combined with `filterBackgroundAudio`.
   * @default false
   */
  diarize?: boolean;
  /**
   * Infer speaker names from the conversation (introductions, greetings, people addressed by
   * name) and deliver them through `onSpeakerNames`. Requires `diarize`. Cannot be combined
   * with `entityRedaction`.
   * @default false
   */
  inferSpeakerNames?: boolean;

  /**
   * Natural-language instruction applied to each committed transcript (max 2000
   * characters). The edited text is delivered through `onEditedTranscript` and attached
   * to the matching committed segment as `editedText`. Cannot be combined with entity
   * detection or redaction. Adds a 30% premium to the base transcription cost, billed for at least 10
   * seconds of audio per committed transcript.
   */
  transcriptEdit?: string;

  /**
   * Detect entities in committed transcripts. Accepts `"all"`, a single entity type or
   * category, or a list of types/categories. The entities are delivered through
   * `onCommittedTranscriptEntities` and attached to the matching committed segment as
   * `entities`, with their text, type and character positions. Cannot be combined with
   * `transcriptEdit`.
   */
  entityDetection?: EntityDetectionOption | EntityDetectionOption[];

  /**
   * Redact entities from committed transcripts. Accepts `"all"`, a single entity type or
   * category, or a list of types/categories. The redacted text is delivered through
   * `onRedactedTranscript` and attached to the matching committed segment as `redactedText`.
   * Cannot be combined with `transcriptEdit` or `inferSpeakerNames`.
   */
  entityRedaction?: EntityDetectionOption | EntityDetectionOption[];
  /**
   * How redacted entities are marked in the redacted text. Only used with `entityRedaction`.
   * @default "enumerated_entity_type"
   */
  entityRedactionMode?: EntityRedactionMode;

  /**
   * Enable background speech filtering to reduce false activations from nearby
   * conversations and ambient noise. When enabled without an explicit `vadThreshold`,
   * the server applies a lower default threshold. Cannot be combined with `diarize`.
   * @default false
   */
  filterBackgroundAudio?: boolean;

  /**
   * Whether the session may be logged by ElevenLabs. Set to `false` to use zero
   * retention mode, which makes history features unavailable for the session.
   * Zero retention mode may only be used by enterprise customers.
   * @default true
   */
  enableLogging?: boolean;
}

export interface UseScribeReturn {
  // State
  status: ScribeStatus;
  isConnected: boolean;
  isTranscribing: boolean;
  isMuted: boolean;
  partialTranscript: string;
  committedTranscripts: TranscriptSegment[];
  error: string | null;

  // Connection methods
  connect: (options?: Partial<ScribeHookOptions>) => Promise<void>;
  disconnect: () => void;

  // Mute / unmute
  mute: () => void;
  unmute: () => void;

  // Audio methods (for manual mode)
  sendAudio: (
    audioBase64: string,
    options?: { commit?: boolean; sampleRate?: number; previousText?: string }
  ) => void;
  commit: () => void;

  // Utility methods
  clearTranscripts: () => void;
  getConnection: () => RealtimeConnection | null;
}

// ============= Hook Implementation =============

function attachToCommit<Key extends "redactedText" | "entities">(
  segments: TranscriptSegment[],
  text: string,
  key: Key,
  value: TranscriptSegment[Key]
): TranscriptSegment[] {
  const occurrence = segments.filter(
    segment =>
      segment.text === text &&
      !("words" in segment) &&
      segment[key] !== undefined
  ).length;
  let committed = 0;
  let timestamped = 0;
  return segments.map(segment => {
    if (segment.text !== text) {
      return segment;
    }
    const index = "words" in segment ? timestamped++ : committed++;
    return index === occurrence ? { ...segment, [key]: value } : segment;
  });
}

export function useScribe(options: ScribeHookOptions = {}): UseScribeReturn {
  const {
    // Callbacks
    onSessionStarted,
    onPartialTranscript,
    onCommittedTranscript,
    onCommittedTranscriptWithTimestamps,
    onEditedTranscript,
    onRedactedTranscript,
    onCommittedTranscriptEntities,
    onDiarizedTranscript,
    onSpeakersMerged,
    onSpeakerNames,
    onError,
    onAuthError,
    onQuotaExceededError,
    onCommitThrottledError,
    onTranscriberError,
    onUnacceptedTermsError,
    onRateLimitedError,
    onInputError,
    onQueueOverflowError,
    onResourceExhaustedError,
    onSessionTimeLimitExceededError,
    onChunkSizeExceededError,
    onInsufficientAudioActivityError,
    onConnect,
    onDisconnect,

    // Connection options
    token: defaultToken,
    modelId: defaultModelId,
    baseUri: defaultBaseUri,
    commitStrategy: defaultCommitStrategy,
    vadSilenceThresholdSecs: defaultVadSilenceThresholdSecs,
    vadThreshold: defaultVadThreshold,
    minSpeechDurationMs: defaultMinSpeechDurationMs,
    minSilenceDurationMs: defaultMinSilenceDurationMs,
    languageCode: defaultLanguageCode,
    secondaryLanguages: defaultSecondaryLanguages,

    // Mode options
    microphone: defaultMicrophone,
    previousText: defaultPreviousText,
    audioFormat: defaultAudioFormat,
    sampleRate: defaultSampleRate,

    // Auto-connect
    autoConnect = false,

    // Timestamps
    includeTimestamps: defaultIncludeTimestamps,
    includeLanguageDetection: defaultIncludeLanguageDetection,

    // Keyterms and verbatim control
    keyterms: defaultKeyterms,
    noVerbatim: defaultNoVerbatim,
    diarize: defaultDiarize,
    inferSpeakerNames: defaultInferSpeakerNames,
    transcriptEdit: defaultTranscriptEdit,
    entityDetection: defaultEntityDetection,
    entityRedaction: defaultEntityRedaction,
    entityRedactionMode: defaultEntityRedactionMode,
    filterBackgroundAudio: defaultFilterBackgroundAudio,

    // Logging
    enableLogging: defaultEnableLogging,
  } = options;

  const connectionRef = useRef<RealtimeConnection | null>(null);

  const [status, setStatus] = useState<ScribeStatus>("disconnected");
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [partialTranscript, setPartialTranscript] = useState<string>("");
  const [committedTranscripts, setCommittedTranscripts] = useState<
    TranscriptSegment[]
  >([]);
  const [error, setError] = useState<string | null>(null);

  // Cleanup on unmount. Clear the ref before close() so a StrictMode
  // remount, which runs this cleanup and then the autoConnect effect again
  // before the socket's close event, does not treat the closing socket as
  // live. That socket's later close is then a different connection.
  useEffect(() => {
    return () => {
      const connection = connectionRef.current;
      connectionRef.current = null;
      connection?.close();
    };
  }, []);

  const connect = useCallback(
    async (runtimeOptions: Partial<ScribeHookOptions> = {}) => {
      if (connectionRef.current) {
        console.warn("Already connected");
        return;
      }

      try {
        setStatus("connecting");
        setError(null);

        // Merge default options with runtime options
        const token = runtimeOptions.token || defaultToken;
        const modelId = runtimeOptions.modelId || defaultModelId;

        if (!token) {
          throw new Error("Token is required");
        }
        if (!modelId) {
          throw new Error("Model ID is required");
        }

        // Determine mode: microphone or manual
        const microphone = runtimeOptions.microphone || defaultMicrophone;
        const audioFormat = runtimeOptions.audioFormat || defaultAudioFormat;
        const sampleRate = runtimeOptions.sampleRate || defaultSampleRate;

        let connection: RealtimeConnection;

        // Include timestamps if explicitly requested OR if the callback is provided
        const includeTimestamps =
          runtimeOptions.includeTimestamps ??
          defaultIncludeTimestamps ??
          !!(
            runtimeOptions.onCommittedTranscriptWithTimestamps ||
            onCommittedTranscriptWithTimestamps
          );
        const includeLanguageDetection =
          runtimeOptions.includeLanguageDetection ??
          defaultIncludeLanguageDetection;
        const enableLogging =
          runtimeOptions.enableLogging ?? defaultEnableLogging;

        // Shared by both modes, so an option is forwarded to the client once
        // instead of having to be repeated per mode.
        const sessionOptions = {
          token,
          modelId,
          baseUri: runtimeOptions.baseUri || defaultBaseUri,
          commitStrategy:
            runtimeOptions.commitStrategy || defaultCommitStrategy,
          vadSilenceThresholdSecs:
            runtimeOptions.vadSilenceThresholdSecs ||
            defaultVadSilenceThresholdSecs,
          vadThreshold: runtimeOptions.vadThreshold || defaultVadThreshold,
          minSpeechDurationMs:
            runtimeOptions.minSpeechDurationMs || defaultMinSpeechDurationMs,
          minSilenceDurationMs:
            runtimeOptions.minSilenceDurationMs || defaultMinSilenceDurationMs,
          languageCode: runtimeOptions.languageCode || defaultLanguageCode,
          secondaryLanguages:
            runtimeOptions.secondaryLanguages ?? defaultSecondaryLanguages,
          keyterms: runtimeOptions.keyterms || defaultKeyterms,
          noVerbatim: runtimeOptions.noVerbatim ?? defaultNoVerbatim,
          diarize: runtimeOptions.diarize ?? defaultDiarize,
          inferSpeakerNames:
            runtimeOptions.inferSpeakerNames ?? defaultInferSpeakerNames,
          transcriptEdit:
            runtimeOptions.transcriptEdit ?? defaultTranscriptEdit,
          entityDetection:
            runtimeOptions.entityDetection ?? defaultEntityDetection,
          entityRedaction:
            runtimeOptions.entityRedaction ?? defaultEntityRedaction,
          entityRedactionMode:
            runtimeOptions.entityRedactionMode ?? defaultEntityRedactionMode,
          filterBackgroundAudio:
            runtimeOptions.filterBackgroundAudio ??
            defaultFilterBackgroundAudio,
          includeTimestamps,
          includeLanguageDetection,
          enableLogging,
        };

        if (microphone) {
          // Microphone mode
          connection = Scribe.connect({
            ...sessionOptions,
            microphone,
            previousText: runtimeOptions.previousText ?? defaultPreviousText,
          } as MicrophoneOptions);
        } else if (audioFormat && sampleRate) {
          // Manual audio mode
          connection = Scribe.connect({
            ...sessionOptions,
            audioFormat,
            sampleRate,
          } as AudioOptions);
        } else {
          throw new Error(
            "Either microphone options or (audioFormat + sampleRate) must be provided"
          );
        }

        connectionRef.current = connection;

        // Transcript, error, and session events from a socket that is no
        // longer current (StrictMode aborted it, or disconnect() cleared it)
        // must not mark the replacement session connected, disconnected, or
        // errored. CLOSE is separate: a null ref still ends this session.
        const onCurrentConnection =
          <Args extends unknown[]>(handler: (...args: Args) => void) =>
          (...args: Args) => {
            if (connectionRef.current !== connection) {
              return;
            }
            handler(...args);
          };

        let sessionSegments: TranscriptSegment[] = [];
        const appendSegment = (segment: TranscriptSegment) => {
          sessionSegments = [...sessionSegments, segment];
          setCommittedTranscripts(prev => [...prev, segment]);
        };
        const attachToSession = <Key extends "redactedText" | "entities">(
          text: string,
          key: Key,
          value: TranscriptSegment[Key]
        ) => {
          const updated = attachToCommit(sessionSegments, text, key, value);
          const attachedIds = new Set(
            updated
              .filter((segment, index) => segment !== sessionSegments[index])
              .map(segment => segment.id)
          );
          sessionSegments = updated;
          setCommittedTranscripts(prev =>
            prev.map(segment =>
              attachedIds.has(segment.id)
                ? { ...segment, [key]: value }
                : segment
            )
          );
        };

        let sessionStarted = false;
        let awaitingAudio = !!microphone;
        const setConnectedWhenReady = () => {
          if (sessionStarted && !awaitingAudio) {
            setStatus(prev => (prev === "connecting" ? "connected" : prev));
          }
        };

        // Set up event listeners
        connection.on(
          RealtimeEvents.SESSION_STARTED,
          onCurrentConnection(() => {
            sessionStarted = true;
            setConnectedWhenReady();
            onSessionStarted?.();
          })
        );

        if (microphone) {
          connection.on(
            RealtimeEvents.AUDIO_STARTED,
            onCurrentConnection(() => {
              awaitingAudio = false;
              setConnectedWhenReady();
            })
          );
        }

        connection.on(
          RealtimeEvents.PARTIAL_TRANSCRIPT,
          onCurrentConnection((data: unknown) => {
            const message = data as PartialTranscriptMessage;
            setPartialTranscript(message.text);
            setStatus("transcribing");
            onPartialTranscript?.(message);
          })
        );

        connection.on(
          RealtimeEvents.COMMITTED_TRANSCRIPT,
          onCurrentConnection((data: unknown) => {
            const message = data as CommittedTranscriptMessage;
            const segment: TranscriptSegment = {
              id: `${Date.now()}-${Math.random()}`,
              text: message.text,
              timestamp: Date.now(),
              isFinal: true,
            };
            appendSegment(segment);
            setPartialTranscript("");
            onCommittedTranscript?.(message);
          })
        );

        connection.on(
          RealtimeEvents.COMMITTED_TRANSCRIPT_WITH_TIMESTAMPS,
          onCurrentConnection((data: unknown) => {
            const message = data as CommittedTranscriptWithTimestampsMessage;
            const sameText = sessionSegments.filter(
              existing => existing.text === message.text
            );
            const occurrence = sameText.filter(
              existing => "words" in existing
            ).length;
            const committed = sameText.filter(
              existing => !("words" in existing)
            )[occurrence];
            appendSegment({
              id: `${Date.now()}-${Math.random()}`,
              text: message.text,
              timestamp: Date.now(),
              isFinal: true,
              languageCode: message.language_code,
              words: message.words,
              ...(committed?.redactedText !== undefined && {
                redactedText: committed.redactedText,
              }),
              ...(committed?.entities !== undefined && {
                entities: committed.entities,
              }),
            });
            setPartialTranscript("");
            onCommittedTranscriptWithTimestamps?.(message);
          })
        );

        connection.on(
          RealtimeEvents.EDITED_TRANSCRIPT,
          onCurrentConnection((data: unknown) => {
            const message = data as EditedTranscriptMessage;
            // Edits run asynchronously and may arrive out of commit order, so the
            // committed segment is matched on its text.
            setCommittedTranscripts(prev =>
              prev.map(segment =>
                segment.text === message.text &&
                segment.editedText === undefined
                  ? { ...segment, editedText: message.edited_text }
                  : segment
              )
            );
            onEditedTranscript?.(message);
          })
        );

        connection.on(
          RealtimeEvents.REDACTED_TRANSCRIPT,
          onCurrentConnection((data: unknown) => {
            const message = data as RedactedTranscriptMessage;
            attachToSession(
              message.text,
              "redactedText",
              message.redacted_text
            );
            onRedactedTranscript?.(message);
          })
        );

        connection.on(
          RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES,
          onCurrentConnection((data: unknown) => {
            const message = data as CommittedTranscriptEntitiesMessage;
            attachToSession(message.text, "entities", message.entities);
            onCommittedTranscriptEntities?.(message);
          })
        );

        connection.on(
          RealtimeEvents.DIARIZED_TRANSCRIPT,
          onCurrentConnection((data: unknown) => {
            onDiarizedTranscript?.(data as DiarizedTranscriptMessage);
          })
        );

        connection.on(
          RealtimeEvents.SPEAKERS_MERGED,
          onCurrentConnection((data: unknown) => {
            onSpeakersMerged?.(data as SpeakersMergedMessage);
          })
        );

        connection.on(
          RealtimeEvents.SPEAKER_NAMES,
          onCurrentConnection((data: unknown) => {
            onSpeakerNames?.(data as SpeakerNamesMessage);
          })
        );

        connection.on(
          RealtimeEvents.ERROR,
          onCurrentConnection((err: unknown) => {
            const message = err as ScribeErrorMessage;
            setError(message.error);
            setStatus("error");
            onError?.(new Error(message.error));
          })
        );

        connection.on(
          RealtimeEvents.AUTH_ERROR,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeAuthErrorMessage;
            setError(message.error);
            setStatus("error");
            onAuthError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.QUOTA_EXCEEDED,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeQuotaExceededErrorMessage;
            setError(message.error);
            setStatus("error");
            onQuotaExceededError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.COMMIT_THROTTLED,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeCommitThrottledErrorMessage;
            setError(message.error);
            setStatus("error");
            onCommitThrottledError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.TRANSCRIBER_ERROR,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeTranscriberErrorMessage;
            setError(message.error);
            setStatus("error");
            onTranscriberError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.UNACCEPTED_TERMS,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeUnacceptedTermsErrorMessage;
            setError(message.error);
            setStatus("error");
            onUnacceptedTermsError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.RATE_LIMITED,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeRateLimitedErrorMessage;
            setError(message.error);
            setStatus("error");
            onRateLimitedError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.INPUT_ERROR,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeInputErrorMessage;
            setError(message.error);
            setStatus("error");
            onInputError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.QUEUE_OVERFLOW,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeQueueOverflowErrorMessage;
            setError(message.error);
            setStatus("error");
            onQueueOverflowError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.RESOURCE_EXHAUSTED,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeResourceExhaustedErrorMessage;
            setError(message.error);
            setStatus("error");
            onResourceExhaustedError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.SESSION_TIME_LIMIT_EXCEEDED,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeSessionTimeLimitExceededErrorMessage;
            setError(message.error);
            setStatus("error");
            onSessionTimeLimitExceededError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.CHUNK_SIZE_EXCEEDED,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeChunkSizeExceededErrorMessage;
            setError(message.error);
            setStatus("error");
            onChunkSizeExceededError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.INSUFFICIENT_AUDIO_ACTIVITY,
          onCurrentConnection((data: unknown) => {
            const message = data as ScribeInsufficientAudioActivityErrorMessage;
            setError(message.error);
            setStatus("error");
            onInsufficientAudioActivityError?.(message);
          })
        );

        connection.on(
          RealtimeEvents.OPEN,
          onCurrentConnection(() => {
            onConnect?.();
          })
        );

        connection.on(RealtimeEvents.CLOSE, () => {
          // A socket that has already been replaced must not tear down the
          // session that replaced it. A null ref still runs: disconnect()
          // clears it before this fires, and that close is this session's.
          if (connectionRef.current && connectionRef.current !== connection) {
            return;
          }

          setStatus("disconnected");
          setIsMuted(false);
          connectionRef.current = null;
          onDisconnect?.();
        });
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to connect";
        setError(errorMessage);
        setStatus("error");
        throw err;
      }
    },
    [
      defaultToken,
      defaultModelId,
      defaultBaseUri,
      defaultCommitStrategy,
      defaultVadSilenceThresholdSecs,
      defaultVadThreshold,
      defaultMinSpeechDurationMs,
      defaultMinSilenceDurationMs,
      defaultLanguageCode,
      defaultSecondaryLanguages,
      defaultMicrophone,
      defaultPreviousText,
      defaultAudioFormat,
      defaultSampleRate,
      defaultIncludeTimestamps,
      defaultIncludeLanguageDetection,
      defaultKeyterms,
      defaultNoVerbatim,
      defaultDiarize,
      defaultInferSpeakerNames,
      defaultTranscriptEdit,
      defaultEntityDetection,
      defaultEntityRedaction,
      defaultEntityRedactionMode,
      defaultFilterBackgroundAudio,
      defaultEnableLogging,
      onSessionStarted,
      onPartialTranscript,
      onCommittedTranscript,
      onCommittedTranscriptWithTimestamps,
      onEditedTranscript,
      onRedactedTranscript,
      onCommittedTranscriptEntities,
      onDiarizedTranscript,
      onSpeakersMerged,
      onSpeakerNames,
      onError,
      onAuthError,
      onQuotaExceededError,
      onCommitThrottledError,
      onTranscriberError,
      onUnacceptedTermsError,
      onRateLimitedError,
      onInputError,
      onQueueOverflowError,
      onResourceExhaustedError,
      onSessionTimeLimitExceededError,
      onChunkSizeExceededError,
      onInsufficientAudioActivityError,
      onConnect,
      onDisconnect,
    ]
  );

  const disconnect = useCallback(() => {
    connectionRef.current?.close();
    connectionRef.current = null;
    setStatus("disconnected");
    setIsMuted(false);
  }, []);

  const mute = useCallback(() => {
    if (!connectionRef.current) {
      throw new Error("Not connected to Scribe");
    }
    connectionRef.current.mute();
    setIsMuted(true);
  }, []);

  const unmute = useCallback(() => {
    if (!connectionRef.current) {
      throw new Error("Not connected to Scribe");
    }
    connectionRef.current.unmute();
    setIsMuted(false);
  }, []);

  const sendAudio = useCallback(
    (
      audioBase64: string,
      options?: { commit?: boolean; sampleRate?: number; previousText?: string }
    ) => {
      if (!connectionRef.current) {
        throw new Error("Not connected to Scribe");
      }
      connectionRef.current.send({ audioBase64, ...options });
    },
    []
  );

  const commit = useCallback(() => {
    if (!connectionRef.current) {
      throw new Error("Not connected to Scribe");
    }
    connectionRef.current.commit();
  }, []);

  const clearTranscripts = useCallback(() => {
    setCommittedTranscripts([]);
    setPartialTranscript("");
  }, []);

  const getConnection = useCallback(() => {
    return connectionRef.current;
  }, []);

  // Auto-connect if enabled
  useEffect(() => {
    if (autoConnect) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- autoConnect intentionally starts the connection when the hook mounts
      connect();
    }
  }, [autoConnect, connect]);

  return {
    // State
    status,
    isConnected: status === "connected" || status === "transcribing",
    isTranscribing: status === "transcribing",
    isMuted,
    partialTranscript,
    committedTranscripts,
    error,

    // Methods
    connect,
    disconnect,
    mute,
    unmute,
    sendAudio,
    commit,
    clearTranscripts,
    getConnection,
  };
}

// Export types and enums from client for convenience
export {
  AudioFormat,
  CommitStrategy,
  RealtimeEvents,
} from "@elevenlabs/client";
export type { RealtimeConnection } from "@elevenlabs/client";
