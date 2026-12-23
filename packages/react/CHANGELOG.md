# @elevenlabs/react

## 1.26.8

### Patch Changes

- 9a30763: Add the `ca-residency` and `au-residency` server locations for the Canada and Australia data residency environments. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept them. Before this change the values fell back to `us`.
- Updated dependencies [9a30763]
  - @elevenlabs/client@1.45.0

## 1.26.7

### Patch Changes

- Updated dependencies [39211dc]
- Updated dependencies [3a9635f]
- Updated dependencies [c12ab27]
  - @elevenlabs/client@1.44.1

## 1.26.6

### Patch Changes

- 775387b: Add the `sg-residency` server location for the Singapore data residency environment. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept it. Before this change the value fell back to `us`.
- Updated dependencies [775387b]
  - @elevenlabs/client@1.44.0

## 1.26.5

### Patch Changes

- Updated dependencies [c431667]
- Updated dependencies [f94c8f0]
  - @elevenlabs/client@1.43.0

## 1.26.4

### Patch Changes

- Updated dependencies [94a7556]
  - @elevenlabs/client@1.42.1

## 1.26.3

### Patch Changes

- Updated dependencies [52056ca]
  - @elevenlabs/client@1.42.0

## 1.26.2

### Patch Changes

- Updated dependencies [e5eba4a]
  - @elevenlabs/client@1.41.0

## 1.26.1

### Patch Changes

- 06c497e: A client tool passed to both `ConversationProvider` and `startSession` (or `useConversation`) is no longer composed with its namesake. The `startSession` tool now replaces the provider one, so the agent receives its real result, or an error when it throws, instead of "Client tool execution successful.". Event callbacks are still composed as before.
- Updated dependencies [06c497e]
  - @elevenlabs/client@1.40.1

## 1.26.0

### Minor Changes

- ec8d760: Add `onAgentResponseMetadata({ metadata, event_id })`, called with the metadata the agent's LLM attached to a response, such as a custom LLM's response metadata. The server sends it only when `agent_response_metadata` is enabled in the agent's client events. The event is still passed to `onDebug` as before. `@elevenlabs/types` gains the `agent_response_metadata` event.

### Patch Changes

- Updated dependencies [ec8d760]
  - @elevenlabs/client@1.40.0

## 1.25.2

### Patch Changes

- f18e042: The `environment` session option is now sent as `environment` on the `conversation_initiation_client_data` message, the field the agent's environment variables resolve against. It is still added to the WebSocket URL and the conversation-token URL as before.
- Updated dependencies [f18e042]
  - @elevenlabs/client@1.39.2

## 1.25.1

### Patch Changes

- Updated dependencies [384df64]
  - @elevenlabs/client@1.39.1

## 1.25.0

### Minor Changes

- b309f8e: Add `onAgentSpeakerChange(voiceId)`, called when audio in a different voice starts playing. Interrupted audio never reports its voice. On WebRTC it is called when the server announces the speaker. `@elevenlabs/types` gains the `agent_speaker` event.
- a5fde30: Add `withAvatarAspectRatio(options, aspectRatio)` to the experimental `./experimental` subpath. It asks for the session's avatar video in `"16:9"`, `"9:16"` or `"1:1"`, which the avatar renders where its model supports that shape. These exports may change in any release.

### Patch Changes

- Updated dependencies [b309f8e]
- Updated dependencies [a5fde30]
- Updated dependencies [f4655f1]
  - @elevenlabs/client@1.39.0

## 1.24.0

### Minor Changes

- 194bf33: Add the `diarize` and `inferSpeakerNames` options to `Scribe.connect()` and dispatch the new `diarized_transcript`, `speakers_merged` and `speaker_names` server messages:
  - `diarize`: adds `words` to every `partial_transcript`, each with a `speaker_id` (`speaker_0`, `speaker_1`, ...) that is `null` until the speaker is identified, and a `segment_index` to every `committed_transcript`. Only supported by `scribe_v3_live`. Cannot be combined with `filterBackgroundAudio`.
  - `inferSpeakerNames`: infer speaker names from the conversation (introductions, greetings, people addressed by name) and send them in `speaker_names` events. Requires `diarize`. Cannot be combined with `entityRedaction`.
  - `diarized_transcript` (`RealtimeEvents.DIARIZED_TRANSCRIPT`), carrying a committed transcript's `words` with their final speakers (`DiarizedTranscriptMessage`). It is sent after its committed transcript, in commit order, with the same `segment_index`.
  - `speakers_merged` (`RealtimeEvents.SPEAKERS_MERGED`), reporting that `from_speaker_id` and `to_speaker_id` are the same person (`SpeakersMergedMessage`): every earlier use of `from_speaker_id` is `to_speaker_id`. Merges chain, so apply them in the order received.
  - `speaker_names` (`RealtimeEvents.SPEAKER_NAMES`), carrying all inferred names keyed by speaker ID (`SpeakerNamesMessage`). It is sent in full each time a name changes.
  - `Word` and React's `WordTimestamp` now type `start`, `end`, `speaker_id`, `characters` and `channel_index` as nullable, matching the `null` the server sends: for times until a word is aligned, for characters on partial and diarized words, for the channel on single-channel audio, and for the speaker when none is identified.
  - `useScribe()` accepts the same `diarize` and `inferSpeakerNames` options, types the partial `words` and committed `segment_index` passed to `onPartialTranscript` and `onCommittedTranscript`, and exposes `onDiarizedTranscript`, `onSpeakersMerged` and `onSpeakerNames` callbacks.

### Patch Changes

- 232f21c: A client tool call for a tool that isn't in `clientTools` is now always answered with an error `client_tool_result`, including when `onUnhandledClientToolCall` is set. Previously, setting that callback stopped the result from being sent, leaving the agent waiting on a tool call nothing would answer. `onUnhandledClientToolCall` is still called, and still replaces the `onError` report.
- Updated dependencies [bca0531]
- Updated dependencies [194bf33]
- Updated dependencies [232f21c]
- Updated dependencies [12bec81]
  - @elevenlabs/client@1.38.0

## 1.23.1

### Patch Changes

- Updated dependencies [9bbf514]
  - @elevenlabs/client@1.37.1

## 1.23.0

### Minor Changes

- 7eedbeb: Sync the conversation initiation types with the published AsyncAPI spec and expose the new overrides, including the prompt knowledge base, on the session config.

### Patch Changes

- 179dc58: Fix `ConversationProvider` so a session started on mount connects under React StrictMode.
- Updated dependencies [d88d47f]
- Updated dependencies [5c7e913]
- Updated dependencies [7eedbeb]
- Updated dependencies [e1a5a46]
- Updated dependencies [de331bc]
  - @elevenlabs/client@1.37.0

## 1.22.1

### Patch Changes

- a6bbdee: WebRTC sessions that end because the LiveKit connection failed now reach `onDisconnect` with `reason: "error"` instead of `reason: "agent"`. This covers rooms that close for a failure reason such as `SIGNAL_CLOSE`, `CONNECTION_TIMEOUT`, `MEDIA_FAILURE` or `AGENT_ERROR`, and the agent dropping out of the room while LiveKit is reconnecting. Rooms the server closes on purpose, and an agent that leaves a connected room, are still reported as `reason: "agent"`.
- Updated dependencies [a6bbdee]
  - @elevenlabs/client@1.36.1

## 1.22.0

### Minor Changes

- a2d3513: Add experimental avatar video under the `./experimental` subpath. Call `enableAvatarVideo()` to request an avatar, then read its video track with `onAvatarVideoTrack(conversation, callback)` or, in React, `useAvatarVideoTrack()`. While the avatar is in a WebRTC call, the SDK plays its audio and follows its speech. If it leaves, the call continues on the agent's voice. These exports may change in any release.

### Patch Changes

- Updated dependencies [a2d3513]
- Updated dependencies [a2d3513]
  - @elevenlabs/client@1.36.0

## 1.21.1

### Patch Changes

- Updated dependencies [3d1c8ef]
  - @elevenlabs/client@1.35.0

## 1.21.0

### Minor Changes

- 29f9b8e: Add the `entityRedaction` and `entityRedactionMode` options to `Scribe.connect()` and dispatch the new `redacted_transcript` server message:
  - `entityRedaction`: redact entities from committed transcripts. Accepts the same values as `entityDetection` (`"all"`, a category, a specific entity type, or a list), sent as repeated `entity_redaction` query params. Cannot be combined with `transcriptEdit`.
  - `entityRedactionMode` (`EntityRedactionMode`): how redacted entities are marked, `"redacted"` (`{REDACTED}`), `"entity_type"` (`{NAME}`) or `"enumerated_entity_type"` (`{NAME_0}`, the server default). Sent as the `entity_redaction_mode` query param only when set.
  - `redacted_transcript` (`RealtimeEvents.REDACTED_TRANSCRIPT`), carrying the committed `text` and its `redacted_text` (`RedactedTranscriptMessage`). It is sent after its committed transcript, in commit order; partial and committed transcripts stay unredacted.
  - `useScribe()` accepts the same `entityRedaction` and `entityRedactionMode` options, exposes an `onRedactedTranscript` callback and attaches the redacted text to the matching entry in `committedTranscripts` as `redactedText`.

### Patch Changes

- Updated dependencies [29f9b8e]
- Updated dependencies [6dab091]
  - @elevenlabs/client@1.34.0

## 1.20.3

### Patch Changes

- 37bdc21: Fix `useScribe` so `autoConnect` keeps one open session under React StrictMode.
- Updated dependencies [23e10c4]
  - @elevenlabs/client@1.33.0

## 1.20.2

### Patch Changes

- Updated dependencies [e92f62e]
  - @elevenlabs/client@1.32.1

## 1.20.1

### Patch Changes

- Updated dependencies [695dadc]
  - @elevenlabs/client@1.32.0

## 1.20.0

### Minor Changes

- 8ed0b79: `useScribe` in microphone mode now reports `status: "connected"` (and `isConnected`) only after the session has started and the first microphone audio frame has been sent, instead of as soon as the session starts.

### Patch Changes

- Updated dependencies [8ed0b79]
- Updated dependencies [93991e2]
  - @elevenlabs/client@1.31.0

## 1.19.1

### Patch Changes

- Updated dependencies [3855a41]
  - @elevenlabs/client@1.30.0

## 1.19.0

### Minor Changes

- dca95fb: Add an `onAudioAlignmentPlayback` callback, called with `{ event_id, alignment }` when an aligned audio chunk starts playing, for syncing text with speech. It is not called on WebRTC connections.

### Patch Changes

- Updated dependencies [dca95fb]
  - @elevenlabs/client@1.29.0

## 1.18.0

### Minor Changes

- bac5c96: Forward the experimental `onConversationHistory` callback to `@elevenlabs/client`.

### Patch Changes

- Updated dependencies [bac5c96]
  - @elevenlabs/client@1.28.0

## 1.17.0

### Minor Changes

- 050aeea: Add a `previousText` option to `Scribe.connect()` and `useScribe()` in microphone mode. It is sent with the first microphone audio chunk to give the model context, such as existing document text, for casing, punctuation and sentence continuation.

### Patch Changes

- Updated dependencies [7f316ec]
- Updated dependencies [050aeea]
  - @elevenlabs/client@1.27.0

## 1.16.0

### Minor Changes

- 33a5042: Add the `transcriptEdit` option to `Scribe.connect()` and dispatch the new `edited_transcript` server message:
  - `transcriptEdit`: a natural-language instruction applied to each committed transcript (max 2000 characters), sent as the `transcript_edit` query param. Cannot be combined with `entityDetection`.
  - `edited_transcript` (`RealtimeEvents.EDITED_TRANSCRIPT`), carrying the committed `text` and its `edited_text` (`EditedTranscriptMessage`). `edited_text` equals `text` when the instruction changed nothing.
  - `useScribe()` accepts the same `transcriptEdit` option, exposes an `onEditedTranscript` callback and attaches the edited text to the matching entry in `committedTranscripts` as `editedText`.

### Patch Changes

- eaab81f: Fix `useScribe` dropping the `secondaryLanguages` option, so a session that sets it now sends `secondary_languages` on the realtime WebSocket URL instead of only `language_code`. The option was added to `Scribe.connect()` but never forwarded by the hook, which passed a fixed subset of the client options.

  `filterBackgroundAudio` was missing for the same reason and is now forwarded too. Both are accepted as hook options and as `connect()` options, like the options around them.

  The two `Scribe.connect()` calls behind the hook's microphone and manual-audio modes now share one options object, so a client option only has to be forwarded once.

- Updated dependencies [32358cc]
- Updated dependencies [e2d1ac7]
- Updated dependencies [33a5042]
  - @elevenlabs/client@1.26.0

## 1.15.2

### Patch Changes

- Updated dependencies [de2f863]
  - @elevenlabs/client@1.25.0

## 1.15.1

### Patch Changes

- Updated dependencies [afd2170]
- Updated dependencies [aad288c]
  - @elevenlabs/client@1.24.0

## 1.15.0

### Minor Changes

- f94ef6d: Add `fileIds` to `sendMultimodalMessage` and dual-send `file` + `files` on the wire.

### Patch Changes

- Updated dependencies [f94ef6d]
  - @elevenlabs/client@1.23.0

## 1.14.0

### Minor Changes

- be9cb0c: Add support for the `external_agent_disconnected` client event. The client SDK exposes a new `onExternalAgentDisconnected` callback, and the widget leaves external-agent mode (and clears the typing indicator) when the external human agent disconnects and the AI agent resumes control.

### Patch Changes

- Updated dependencies [b60d460]
- Updated dependencies [be9cb0c]
- Updated dependencies [dce9815]
- Updated dependencies [ce34dbc]
- Updated dependencies [ce34dbc]
- Updated dependencies [79a9d4f]
  - @elevenlabs/client@1.22.0

## 1.13.0

### Minor Changes

- eea19d2: Add support for the `context_usage` server event via a new `onContextUsage` callback. The event is emitted after each completed agent turn and reports `{ event_id, model, context_tokens, context_limit_tokens }`, where `context_tokens` is the prompt size of the turn's last LLM generation and `context_limit_tokens` is that model's maximum context window — useful for surfacing how close a long conversation is to the context limit.

### Patch Changes

- Updated dependencies [eea19d2]
- Updated dependencies [e3d1c40]
  - @elevenlabs/client@1.21.0

## 1.12.4

### Patch Changes

- Updated dependencies [d73eca4]
  - @elevenlabs/client@1.20.0

## 1.12.3

### Patch Changes

- Updated dependencies [a82a0c5]
- Updated dependencies [118fd04]
- Updated dependencies [f4c5588]
  - @elevenlabs/client@1.19.1

## 1.12.2

### Patch Changes

- 880edd2: Expose missing realtime speech-to-text options on `Scribe.connect()`, matching [elevenlabs-js#436](https://github.com/elevenlabs/elevenlabs-js/pull/436):
  - `secondaryLanguages`: additional language codes that may be present in the audio, sent as repeated `secondary_languages` query params.
  - `entityDetection`: detect entities (PII, PHI, PCI, offensive language, or specific types) on committed transcripts. Accepts a single value or a list.
  - `filterBackgroundAudio`: enable background speech filtering to reduce false activations from nearby conversations and ambient noise.

  New server messages are now dispatched instead of being dropped:
  - `final_transcript` and `final_transcript_with_timestamps` (`RealtimeEvents.FINAL_TRANSCRIPT` / `FINAL_TRANSCRIPT_WITH_TIMESTAMPS`)
  - `committed_transcript_entities`, carrying `DetectedEntity[]` (`RealtimeEvents.COMMITTED_TRANSCRIPT_ENTITIES`)
  - `invalid_request`, sent when the server rejects the connection parameters (`RealtimeEvents.INVALID_REQUEST`), emitted alongside the generic `ERROR` event

  Also fixes `vadSilenceThresholdSecs`, `minSpeechDurationMs`, and `minSilenceDurationMs` lower-bound validation to treat the bound as inclusive, matching the API (e.g. `vadSilenceThresholdSecs: 0.3` is now accepted instead of being rejected client-side).

  The `scribe.asyncapi.yaml` schema (and the generated `Word`/`CommittedTranscriptWithTimestampsMessage`/`FinalTranscriptWithTimestampsMessage` types) was cross-checked against the live contract at `https://api.elevenlabs.io/speech-to-text-asyncapi.yml`. The `words[]` shape is identical between `committed_transcript_with_timestamps` and `final_transcript_with_timestamps` on that contract (both support `"audio_event"`, per-character timings, and `channel_index`), so both messages now share a single `Word` type instead of the narrower shape `committed_transcript_with_timestamps` previously used. `Config` also gained `timestamps_granularity` and `max_tokens_to_recompute` to match the session config the server echoes back.

  `@elevenlabs/react`'s `useScribe().committedTranscripts[].words` (`WordTimestamp`) is updated to match: `type` now includes `"audio_event"`, `characters` is now `WordTimestampCharacter[]` (each with its own `start`/`end`) instead of `string[]`, and a `channel_index` field was added.

- a068144: Fix a microphone-setup failure wedging `useScribe`, so a denied or dismissed
  permission prompt can be retried without remounting.

  A microphone-mode session whose `getUserMedia` call rejects can never send
  audio, but the socket was left open holding that session. `useScribe` kept its
  connection ref, and every later `connect()` short-circuited on `"Already
connected"`. The failed setup now closes the connection, which releases the
  stranded socket and lets the hook's existing close handling clear the ref.
  `onError` still fires first; the session then ends as `disconnected` with the
  error preserved.

  The hook's close handler also nulled its ref for whichever connection reported
  a close, so a late close from a replaced socket tore down the session that had
  replaced it — the race a consumer hit when working around the above with
  disconnect-then-reconnect. A close is now ignored when a newer connection owns
  the ref, while an explicit `disconnect()` still reports normally.

- Updated dependencies [880edd2]
- Updated dependencies [a068144]
  - @elevenlabs/client@1.19.0

## 1.12.1

### Patch Changes

- 92e70c6: Fix conversation state consistency through disconnect:
  - `BaseConversation` now always reaches the `disconnected` status and fires `onDisconnect`, even when session teardown throws.
  - `ConversationProvider` no longer lets a late `onDisconnect` from a previous session clear a newer session's state, and no longer leaks unhandled rejections from `endSession()`.
  - `useConversationStatus` now reports `disconnected` as soon as teardown starts, instead of holding `connected` while the conversation was already released — consumers guarding conversation access with `status === "connected"` could previously crash during disconnect.

- Updated dependencies [92e70c6]
- Updated dependencies [93cf08c]
- Updated dependencies [1a1f440]
- Updated dependencies [fb06e12]
  - @elevenlabs/client@1.18.0

## 1.12.0

### Minor Changes

- a96f220: Add `enableLogging` option (`boolean`) to the Scribe realtime API, available on `Scribe.connect` and the `useScribe` hook. Setting it to `false` sends `enable_logging=false` on the WebSocket URL, which runs the session in zero retention mode so history features are unavailable for it. Zero retention mode may only be used by enterprise customers.

### Patch Changes

- Updated dependencies [a96f220]
  - @elevenlabs/client@1.17.0

## 1.11.0

### Minor Changes

- 139ed79: Add `onAgentReasoningResponsePart` callback to receive streaming reasoning response
  events from the agent. The callback receives `{ text, type, event_id }` where type
  is one of "start", "delta", or "stop".

### Patch Changes

- Updated dependencies [139ed79]
  - @elevenlabs/client@1.16.0

## 1.10.2

### Patch Changes

- Updated dependencies [6b1f43d]
  - @elevenlabs/client@1.15.2

## 1.10.1

### Patch Changes

- Updated dependencies [df7f31a]
- Updated dependencies [bb001b1]
- Updated dependencies [d8892fd]
- Updated dependencies [0f12b01]
  - @elevenlabs/client@1.15.1

## 1.10.0

### Minor Changes

- f149d9d: Add a dedicated `onPing` callback that surfaces `ping` events (including the estimated `ping_ms`) to consumers. The SDK still replies to pings with a `pong` automatically; the callback is informational, useful for e.g. reporting connection latency. Also clarifies the documentation for `ping_ms`: "Estimated ping in milliseconds, based on previous ping/pong timing."

### Patch Changes

- Updated dependencies [f149d9d]
  - @elevenlabs/client@1.15.0

## 1.9.1

### Patch Changes

- @elevenlabs/client@1.14.1

## 1.9.0

### Minor Changes

- 2277139: Allow `sendFeedback` to clear feedback by passing `null`. `sendFeedback(like, eventId?)` now accepts `null` as the first parameter; when passed it sends `score: null` to clear the feedback on that event, allowing users to remove their like/dislike rating.

### Patch Changes

- Updated dependencies [2277139]
  - @elevenlabs/client@1.14.0

## 1.8.0

### Minor Changes

- 44336a2: Allow `sendFeedback` to target a past message by `event_id`. `sendFeedback(like, eventId?)` now accepts an optional event id; when provided it rates that specific message, and when omitted it rates the latest agent turn.

  `canSendFeedback` now reflects whether the conversation is connected rather than whether the latest turn is unrated, so feedback can be sent for any message (including re-rating) while the session is live.

### Patch Changes

- Updated dependencies [44336a2]
  - @elevenlabs/client@1.13.0

## 1.7.1

### Patch Changes

- Updated dependencies [71bc3d5]
  - @elevenlabs/client@1.12.1

## 1.7.0

### Minor Changes

- bce3fac: Expose includeLanguageDetection for realtime Scribe sessions, including React useScribe support for requesting and reading detected language metadata.

### Patch Changes

- Updated dependencies [c086dad]
- Updated dependencies [bce3fac]
  - @elevenlabs/client@1.12.0

## 1.6.8

### Patch Changes

- Updated dependencies [8b362c9]
  - @elevenlabs/client@1.11.2

## 1.6.7

### Patch Changes

- @elevenlabs/client@1.11.1

## 1.6.6

### Patch Changes

- Updated dependencies [062d715]
  - @elevenlabs/client@1.11.0

## 1.6.5

### Patch Changes

- Updated dependencies [fdad576]
  - @elevenlabs/client@1.10.0

## 1.6.4

### Patch Changes

- d1cadcd: Make microphone input chunk duration configurable via `inputChunkDurationMs` (default 25ms).
- Updated dependencies [d1cadcd]
  - @elevenlabs/client@1.9.0

## 1.6.3

### Patch Changes

- Updated dependencies [a9dcb56]
  - @elevenlabs/client@1.8.1

## 1.6.2

### Patch Changes

- Updated dependencies [796ade1]
  - @elevenlabs/client@1.8.0

## 1.6.1

### Patch Changes

- Updated dependencies [ae50508]
  - @elevenlabs/client@1.7.1

## 1.6.0

### Minor Changes

- 1216ded: Add full tool result payload support to `onAgentToolResponse`.

  The `onAgentToolResponse` callback now also receives `agent_tool_response_full_payload` server events, delivering the raw `full_tool_result` string (capped at 64 KB) alongside the existing summary events. Consumers can distinguish between the two by checking for the presence of `full_tool_result` on the payload. To receive full payloads, enable the `agent_tool_response_full_payload` client event in the agent's configuration UI.

  ```tsx
  <ConversationProvider
    agentId="…"
    onAgentToolResponse={payload => {
      if ("full_tool_result" in payload) {
        if (payload.truncated) {
          console.warn("full payload truncated to 64 KB");
        }
        console.log(payload.tool_name, payload.full_tool_result);
      } else {
        console.log(payload.tool_call_id, payload.is_error);
      }
    }}
  >
    …
  </ConversationProvider>
  ```

  The same callback is available on `useConversation`, `startSession`, and the lower-level `Conversation.startSession` in `@elevenlabs/client`.

### Patch Changes

- Updated dependencies [1216ded]
  - @elevenlabs/client@1.7.0

## 1.5.0

### Minor Changes

- 84ec003: Add native mute/unmute support to Scribe realtime STT integration. `RealtimeConnection` now exposes `mute()`, `unmute()`, and `isMuted`. The `useScribe` React hook surfaces these as `isMuted` state with `mute()` and `unmute()` callbacks.
- 3b40bda: Add an `onAgentResponseCorrection` callback for agent response correction events.

### Patch Changes

- Updated dependencies [84ec003]
- Updated dependencies [3b40bda]
  - @elevenlabs/client@1.6.0

## 1.4.0

### Minor Changes

- 8c6213f: Add optional `contextId` to `sendContextualUpdate` for deduplicating contextual updates

### Patch Changes

- 1153428: Add `llm` to the typed agent prompt override for conversation sessions.
- 33c38e4: Allow `useScribe` microphone `deviceId` to use full `ConstrainDOMString` constraints.
- Updated dependencies [8c6213f]
- Updated dependencies [1153428]
  - @elevenlabs/client@1.5.0

## 1.3.0

### Minor Changes

- a8c2d5d: Add `keyterms` option (`string[]`) to the Scribe realtime API. Biases the model towards specific terms (max 50 keyterms, each up to 20 chars), passed as repeated query params on the WebSocket URL.
- a8c2d5d: Add `noVerbatim` option (`boolean`) to the Scribe realtime API. When enabled, removes filler words, false starts, and disfluencies from transcripts.

### Patch Changes

- Updated dependencies [a8c2d5d]
- Updated dependencies [a8c2d5d]
- Updated dependencies [3a9d14a]
  - @elevenlabs/client@1.4.0

## 1.2.1

### Patch Changes

- Updated dependencies [748cbe0]
  - @elevenlabs/client@1.3.1

## 1.2.0

### Minor Changes

- 606d018: Introduced support for the upload conversation file endpoint

### Patch Changes

- Updated dependencies [606d018]
  - @elevenlabs/client@1.3.0

## 1.1.1

### Patch Changes

- 4237f72: Fix conversation startup readiness so `onConnect` runs after the session is marked connected and React has synchronized `conversationRef`. Also expose and forward `onConversationCreated` for consumers that need the created `Conversation` instance before `onConnect`.
- Updated dependencies [4237f72]
  - @elevenlabs/client@1.2.1

## 1.1.0

### Minor Changes

- 0d5c368: Fix getInputVolume/getOutputVolume returning 0 in React Native by adding native volume providers using LiveKit's RMS and multiband FFT processors.

  **Breaking:** `getByteFrequencyData()` now returns data focused on the human voice range (100-8000 Hz) instead of the full spectrum (0 to sampleRate/2). On web, `getVolume()` is also computed from this range. The deprecated `getAnalyser()` method still provides direct access to the raw `AnalyserNode` for consumers needing full-spectrum data.

### Patch Changes

- 806edd0: Fix `startSession` errors being swallowed instead of surfaced via `onError` in `ConversationProvider`. Previously, when `Conversation.startSession()` rejected (e.g. "agent not found"), the UI would get stuck in "connecting" with no error feedback.
- Updated dependencies [0d5c368]
  - @elevenlabs/client@1.2.0

## 1.0.3

### Patch Changes

- 50ea6ef: fix: use explicit .js extensions in ESM imports for Node.js compatibility

  Switch `moduleResolution` from `bundler` to `nodenext` and add `.js` extensions to all relative imports. The published packages use `"type": "module"` but the compiled output had extensionless imports, which breaks Node.js ESM resolution. Also add `"type": "module"` to `@elevenlabs/types`.

- Updated dependencies [50ea6ef]
  - @elevenlabs/client@1.1.2

## 1.0.2

### Patch Changes

- f29c44b: Expose `sendMultimodalMessage` in `useConversationControls` hook. Export `MultimodalMessageInput` type from `@elevenlabs/client`.
- Updated dependencies [f29c44b]
  - @elevenlabs/client@1.1.1

## 1.0.1

### Patch Changes

- Updated dependencies [0b24a1a]
  - @elevenlabs/client@1.1.0

## 1.0.0

### Major Changes

- 93a247e: **Breaking:** `useConversation` now requires a `ConversationProvider` ancestor. The hook accepts the same options as before and returns the same shape, but must be rendered inside a provider.

  **New fields** on the return value: `isMuted`, `setMuted`, `isListening`, `mode`, and `message`.

  **Removed exports:**
  - `DeviceFormatConfig` — use `FormatConfig` from `@elevenlabs/client` instead.
  - `DeviceInputConfig` — use `InputDeviceConfig` from `@elevenlabs/client` instead.

  **Re-export change:** `@elevenlabs/react` now re-exports all of `@elevenlabs/client` via `export *`, replacing the previous selective re-exports.

  ## Migration

  Wrap your app (or the relevant subtree) in a `ConversationProvider`. Options can live on the provider, on the hook, or both — the provider merges them.

  **Before:**

  ```tsx
  import { useConversation } from "@elevenlabs/react";

  function App() {
    const { status, isSpeaking, startSession, endSession } = useConversation({
      agentId: "your-agent-id",
      onMessage: message => console.log(message),
      onError: error => console.error(error),
    });

    return (
      <div>
        <p>Status: {status}</p>
        <p>{isSpeaking ? "Agent is speaking" : "Agent is listening"}</p>
        <button onClick={() => startSession()}>Start</button>
        <button onClick={() => endSession()}>Stop</button>
      </div>
    );
  }
  ```

  **After:**

  ```tsx
  import { ConversationProvider, useConversation } from "@elevenlabs/react";

  function App() {
    return (
      <ConversationProvider>
        <Conversation />
      </ConversationProvider>
    );
  }

  function Conversation() {
    const { status, isSpeaking, startSession, endSession } = useConversation({
      agentId: "your-agent-id",
      onMessage: message => console.log(message),
      onError: error => console.error(error),
    });

    return (
      <div>
        <p>Status: {status}</p>
        <p>{isSpeaking ? "Agent is speaking" : "Agent is listening"}</p>
        <button onClick={() => startSession()}>Start</button>
        <button onClick={() => endSession()}>Stop</button>
      </div>
    );
  }
  ```

- f174972: **Breaking:** `DeviceFormatConfig` and `DeviceInputConfig` have been removed. Use `FormatConfig` and `InputDeviceConfig` from `@elevenlabs/client` instead.

  These were duplicates of types already exported by `@elevenlabs/client`. `changeOutputDevice()` now accepts `FormatConfig & OutputConfig` (previously `DeviceFormatConfig & OutputConfig`).

  **Before:**

  ```ts
  import type {
    DeviceFormatConfig,
    DeviceInputConfig,
  } from "@elevenlabs/react";

  await conversation.changeInputDevice({
    format: "pcm",
    sampleRate: 16000,
    inputDeviceId: "my-device",
  });
  await conversation.changeOutputDevice({
    format: "pcm",
    sampleRate: 16000,
    outputDeviceId: "my-device",
  });
  ```

  **After:**

  ```ts
  import type {
    FormatConfig,
    InputDeviceConfig,
    OutputConfig,
  } from "@elevenlabs/client";

  await conversation.changeInputDevice({
    format: "pcm",
    sampleRate: 16000,
    inputDeviceId: "my-device",
  });
  await conversation.changeOutputDevice({
    format: "pcm",
    sampleRate: 16000,
    outputDeviceId: "my-device",
  });
  ```

  **Migration:** Replace `DeviceFormatConfig` with `FormatConfig` and `DeviceInputConfig` with `InputDeviceConfig`, both imported from `@elevenlabs/client`. The runtime values are unchanged — only the type imports need updating.

### Minor Changes

- 1fd59f9: Add controlled mute state support to `ConversationProvider`. Pass `isMuted` and `onMutedChange` props to own the microphone mute lifecycle externally (e.g. persist in localStorage across sessions). When omitted, mute state is managed internally as before.
- 93a247e: Add granular conversation hooks for better render performance. Each hook subscribes to an independent slice of conversation state, so a status change won't re-render a component that only uses mode, and vice versa.

  **New hooks:**
  - `useConversationControls()` — stable action methods: `startSession`, `endSession`, `sendUserMessage`, `setVolume`, `changeInputDevice`, `changeOutputDevice`, `sendContextualUpdate`, `sendFeedback`, `sendUserActivity`, `sendMCPToolApprovalResult`, `getId`, `getInputByteFrequencyData`, `getOutputByteFrequencyData`, `getInputVolume`, `getOutputVolume`. References are stable across renders and never cause re-renders.
  - `useConversationStatus()` — reactive `status` (`"disconnected" | "connecting" | "connected" | "error"`) and optional `message`.
  - `useConversationInput()` — reactive `isMuted` state and `setMuted` action.
  - `useConversationMode()` — reactive `mode` (`"speaking" | "listening"`) with `isSpeaking` / `isListening` convenience booleans.
  - `useConversationFeedback()` — `canSendFeedback` state and `sendFeedback(like: boolean)` action.
  - `useRawConversation()` — escape hatch returning the raw `Conversation` instance or `null`.

  **New types:** `ConversationControlsValue`, `ConversationStatusValue`, `ConversationInputValue`, `ConversationModeValue`, `ConversationFeedbackValue`.

  All hooks must be used within a `ConversationProvider`.

  ## Migrating from `useConversation` to granular hooks

  With `useConversation`, every state change re-renders the consuming component. The granular hooks let you split your UI so each component subscribes only to what it needs:

  | `useConversation` return value               | Granular hook               |
  | -------------------------------------------- | --------------------------- |
  | `status`, `message`                          | `useConversationStatus()`   |
  | `isSpeaking`, `isListening`, `mode`          | `useConversationMode()`     |
  | `canSendFeedback`, `sendFeedback`            | `useConversationFeedback()` |
  | `isMuted`, `setMuted`                        | `useConversationInput()`    |
  | `startSession`, `endSession`, `setVolume`, … | `useConversationControls()` |

  ```tsx
  import {
    ConversationProvider,
    useConversationStatus,
    useConversationMode,
    useConversationControls,
    useConversationInput,
    useConversationFeedback,
  } from "@elevenlabs/react";

  function App() {
    return (
      <ConversationProvider agentId="your-agent-id">
        <StatusBadge />
        <Controls />
        <MuteButton />
        <FeedbackButtons />
        <ModeIndicator />
      </ConversationProvider>
    );
  }

  /** Only re-renders when status changes. */
  function StatusBadge() {
    const { status } = useConversationStatus();
    return <span className={`badge badge-${status}`}>{status}</span>;
  }

  /** Never re-renders — controls are stable references. */
  function Controls() {
    const { startSession, endSession } = useConversationControls();
    return (
      <div>
        <button onClick={() => startSession()}>Start</button>
        <button onClick={() => endSession()}>Stop</button>
      </div>
    );
  }

  /** Only re-renders when mute state changes. */
  function MuteButton() {
    const { isMuted, setMuted } = useConversationInput();
    return (
      <button onClick={() => setMuted(!isMuted)}>
        {isMuted ? "Unmute" : "Mute"}
      </button>
    );
  }

  /** Only re-renders when feedback availability changes. */
  function FeedbackButtons() {
    const { canSendFeedback, sendFeedback } = useConversationFeedback();
    if (!canSendFeedback) return null;
    return (
      <div>
        <button onClick={() => sendFeedback(true)}>👍</button>
        <button onClick={() => sendFeedback(false)}>👎</button>
      </div>
    );
  }

  /** Only re-renders when mode changes. */
  function ModeIndicator() {
    const { isSpeaking, isListening } = useConversationMode();
    return (
      <p>
        {isSpeaking
          ? "Agent is speaking..."
          : isListening
            ? "Listening..."
            : ""}
      </p>
    );
  }
  ```

- 245ce5c: Add `useConversationClientTool` hook for dynamically registering client tools from React components.

  Tools added or removed after session start are immediately visible to `BaseConversation` at call time, since it performs dynamic property lookup on the same object reference. A fresh `clientTools` object is created per `startSession` call, merging option-provided tools with hook-registered tools. Duplicate tool names (hook-vs-hook or hook-vs-option) are detected and throw an error.

  The hook accepts an optional `ClientTools` type parameter — an interface mapping tool names to function signatures — enabling type-safe tool name constraints and handler param/return inference.

  **New hook:**
  - `useConversationClientTool(name, handler)` — registers a client tool that the agent can invoke, automatically cleaning up on unmount.

  **New types:** `ClientTool`, `ClientTools`, `ClientToolResult`.

  ```tsx
  // Untyped — parameters are Record<string, unknown>
  useConversationClientTool("get_weather", params => {
    return `Weather in ${params.city} is sunny.`;
  });

  // Type-safe — tool names are constrained, params and return types are inferred
  type Tools = {
    get_weather: (params: { city: string }) => string;
    set_volume: (params: { level: number }) => void;
  };

  useConversationClientTool<Tools>("get_weather", params => {
    // params: { city: string }, must return string
    return `Weather in ${params.city} is sunny.`;
  });
  ```

### Patch Changes

- 1dbda93: Return 0 from `getInputVolume()`/`getOutputVolume()` and empty `Uint8Array` from `getInputByteFrequencyData()`/`getOutputByteFrequencyData()` instead of throwing when no active conversation or analyser is available. This avoids forcing consumers (e.g., animation loops) to wrap every call in try-catch.
- a72ca40: Export `ConversationStatus` type alias.
- a8883a1: Replace microbundle with rolldown for IIFE builds (client, react) and tsc-only builds (react-native). No public API changes — the CDN bundle format changes from UMD to IIFE.
- Updated dependencies [f174972]
- Updated dependencies [f174972]
- Updated dependencies [f174972]
- Updated dependencies [1dbda93]
- Updated dependencies [1dc66aa]
- Updated dependencies [f174972]
- Updated dependencies [a8883a1]
- Updated dependencies [f174972]
  - @elevenlabs/client@1.0.0

## 0.15.0

### Minor Changes

- 1b84231: Add `guardrail_triggered` server-to-client WebSocket event, emitted when a guardrail is triggered during the conversation.

  **New callback:** `onGuardrailTriggered` on `Callbacks` — fires when the server detects a guardrail violation.

  ```js
  const conversation = await Conversation.startSession({
    agentId: "your-agent-id",
    onGuardrailTriggered: () => {
      console.log("A guardrail was triggered");
    },
  });
  ```

### Patch Changes

- Updated dependencies [1b84231]
- Updated dependencies [2e37cd9]
  - @elevenlabs/client@0.16.0

## 1.0.0-rc.1

### Patch Changes

- @elevenlabs/client@1.0.0-rc.1

## 1.0.0-rc.0

### Major Changes

- cea40aa: **Breaking:** `useConversation` now requires a `ConversationProvider` ancestor. The hook accepts the same options as before and returns the same shape, but must be rendered inside a provider.

  **New fields** on the return value: `isMuted`, `setMuted`, `isListening`, `mode`, and `message`.

  **Removed exports:**
  - `DeviceFormatConfig` — use `FormatConfig` from `@elevenlabs/client` instead.
  - `DeviceInputConfig` — use `InputDeviceConfig` from `@elevenlabs/client` instead.

  **Re-export change:** `@elevenlabs/react` now re-exports all of `@elevenlabs/client` via `export *`, replacing the previous selective re-exports.

  ## Migration

  Wrap your app (or the relevant subtree) in a `ConversationProvider`. Options can live on the provider, on the hook, or both — the provider merges them.

  **Before:**

  ```tsx
  import { useConversation } from "@elevenlabs/react";

  function App() {
    const { status, isSpeaking, startSession, endSession } = useConversation({
      agentId: "your-agent-id",
      onMessage: message => console.log(message),
      onError: error => console.error(error),
    });

    return (
      <div>
        <p>Status: {status}</p>
        <p>{isSpeaking ? "Agent is speaking" : "Agent is listening"}</p>
        <button onClick={() => startSession()}>Start</button>
        <button onClick={() => endSession()}>Stop</button>
      </div>
    );
  }
  ```

  **After:**

  ```tsx
  import { ConversationProvider, useConversation } from "@elevenlabs/react";

  function App() {
    return (
      <ConversationProvider>
        <Conversation />
      </ConversationProvider>
    );
  }

  function Conversation() {
    const { status, isSpeaking, startSession, endSession } = useConversation({
      agentId: "your-agent-id",
      onMessage: message => console.log(message),
      onError: error => console.error(error),
    });

    return (
      <div>
        <p>Status: {status}</p>
        <p>{isSpeaking ? "Agent is speaking" : "Agent is listening"}</p>
        <button onClick={() => startSession()}>Start</button>
        <button onClick={() => endSession()}>Stop</button>
      </div>
    );
  }
  ```

- 81013c0: **Breaking:** `DeviceFormatConfig` and `DeviceInputConfig` have been removed. Use `FormatConfig` and `InputDeviceConfig` from `@elevenlabs/client` instead.

  These were duplicates of types already exported by `@elevenlabs/client`. `changeOutputDevice()` now accepts `FormatConfig & OutputConfig` (previously `DeviceFormatConfig & OutputConfig`).

  **Before:**

  ```ts
  import type {
    DeviceFormatConfig,
    DeviceInputConfig,
  } from "@elevenlabs/react";

  await conversation.changeInputDevice({
    format: "pcm",
    sampleRate: 16000,
    inputDeviceId: "my-device",
  });
  await conversation.changeOutputDevice({
    format: "pcm",
    sampleRate: 16000,
    outputDeviceId: "my-device",
  });
  ```

  **After:**

  ```ts
  import type {
    FormatConfig,
    InputDeviceConfig,
    OutputConfig,
  } from "@elevenlabs/client";

  await conversation.changeInputDevice({
    format: "pcm",
    sampleRate: 16000,
    inputDeviceId: "my-device",
  });
  await conversation.changeOutputDevice({
    format: "pcm",
    sampleRate: 16000,
    outputDeviceId: "my-device",
  });
  ```

  **Migration:** Replace `DeviceFormatConfig` with `FormatConfig` and `DeviceInputConfig` with `InputDeviceConfig`, both imported from `@elevenlabs/client`. The runtime values are unchanged — only the type imports need updating.

### Minor Changes

- cea40aa: Add granular conversation hooks for better render performance. Each hook subscribes to an independent slice of conversation state, so a status change won't re-render a component that only uses mode, and vice versa.

  **New hooks:**
  - `useConversationControls()` — stable action methods: `startSession`, `endSession`, `sendUserMessage`, `setVolume`, `changeInputDevice`, `changeOutputDevice`, `sendContextualUpdate`, `sendFeedback`, `sendUserActivity`, `sendMCPToolApprovalResult`, `getId`, `getInputByteFrequencyData`, `getOutputByteFrequencyData`, `getInputVolume`, `getOutputVolume`. References are stable across renders and never cause re-renders.
  - `useConversationStatus()` — reactive `status` (`"disconnected" | "connecting" | "connected" | "error"`) and optional `message`.
  - `useConversationInput()` — reactive `isMuted` state and `setMuted` action.
  - `useConversationMode()` — reactive `mode` (`"speaking" | "listening"`) with `isSpeaking` / `isListening` convenience booleans.
  - `useConversationFeedback()` — `canSendFeedback` state and `sendFeedback(like: boolean)` action.
  - `useRawConversation()` — escape hatch returning the raw `Conversation` instance or `null`.

  **New types:** `ConversationControlsValue`, `ConversationStatusValue`, `ConversationInputValue`, `ConversationModeValue`, `ConversationFeedbackValue`.

  All hooks must be used within a `ConversationProvider`.

  ## Migrating from `useConversation` to granular hooks

  With `useConversation`, every state change re-renders the consuming component. The granular hooks let you split your UI so each component subscribes only to what it needs:

  | `useConversation` return value               | Granular hook               |
  | -------------------------------------------- | --------------------------- |
  | `status`, `message`                          | `useConversationStatus()`   |
  | `isSpeaking`, `isListening`, `mode`          | `useConversationMode()`     |
  | `canSendFeedback`, `sendFeedback`            | `useConversationFeedback()` |
  | `isMuted`, `setMuted`                        | `useConversationInput()`    |
  | `startSession`, `endSession`, `setVolume`, … | `useConversationControls()` |

  ```tsx
  import {
    ConversationProvider,
    useConversationStatus,
    useConversationMode,
    useConversationControls,
    useConversationInput,
    useConversationFeedback,
  } from "@elevenlabs/react";

  function App() {
    return (
      <ConversationProvider agentId="your-agent-id">
        <StatusBadge />
        <Controls />
        <MuteButton />
        <FeedbackButtons />
        <ModeIndicator />
      </ConversationProvider>
    );
  }

  /** Only re-renders when status changes. */
  function StatusBadge() {
    const { status } = useConversationStatus();
    return <span className={`badge badge-${status}`}>{status}</span>;
  }

  /** Never re-renders — controls are stable references. */
  function Controls() {
    const { startSession, endSession } = useConversationControls();
    return (
      <div>
        <button onClick={() => startSession()}>Start</button>
        <button onClick={() => endSession()}>Stop</button>
      </div>
    );
  }

  /** Only re-renders when mute state changes. */
  function MuteButton() {
    const { isMuted, setMuted } = useConversationInput();
    return (
      <button onClick={() => setMuted(!isMuted)}>
        {isMuted ? "Unmute" : "Mute"}
      </button>
    );
  }

  /** Only re-renders when feedback availability changes. */
  function FeedbackButtons() {
    const { canSendFeedback, sendFeedback } = useConversationFeedback();
    if (!canSendFeedback) return null;
    return (
      <div>
        <button onClick={() => sendFeedback(true)}>👍</button>
        <button onClick={() => sendFeedback(false)}>👎</button>
      </div>
    );
  }

  /** Only re-renders when mode changes. */
  function ModeIndicator() {
    const { isSpeaking, isListening } = useConversationMode();
    return (
      <p>
        {isSpeaking
          ? "Agent is speaking..."
          : isListening
            ? "Listening..."
            : ""}
      </p>
    );
  }
  ```

- cfea047: Add `useConversationClientTool` hook for dynamically registering client tools from React components.

  Tools added or removed after session start are immediately visible to `BaseConversation` at call time, since it performs dynamic property lookup on the same object reference. A fresh `clientTools` object is created per `startSession` call, merging option-provided tools with hook-registered tools. Duplicate tool names (hook-vs-hook or hook-vs-option) are detected and throw an error.

  The hook accepts an optional `ClientTools` type parameter — an interface mapping tool names to function signatures — enabling type-safe tool name constraints and handler param/return inference.

  **New hook:**
  - `useConversationClientTool(name, handler)` — registers a client tool that the agent can invoke, automatically cleaning up on unmount.

  **New types:** `ClientTool`, `ClientTools`, `ClientToolResult`.

  ```tsx
  // Untyped — parameters are Record<string, unknown>
  useConversationClientTool("get_weather", params => {
    return `Weather in ${params.city} is sunny.`;
  });

  // Type-safe — tool names are constrained, params and return types are inferred
  type Tools = {
    get_weather: (params: { city: string }) => string;
    set_volume: (params: { level: number }) => void;
  };

  useConversationClientTool<Tools>("get_weather", params => {
    // params: { city: string }, must return string
    return `Weather in ${params.city} is sunny.`;
  });
  ```

### Patch Changes

- 77798c7: Export `ConversationStatus` type alias.
- ea66b5e: Replace microbundle with rolldown for IIFE builds (client, react) and tsc-only builds (react-native). No public API changes — the CDN bundle format changes from UMD to IIFE.
- Updated dependencies [81013c0]
- Updated dependencies [81013c0]
- Updated dependencies [81013c0]
- Updated dependencies [81013c0]
- Updated dependencies [ea66b5e]
- Updated dependencies [81013c0]
  - @elevenlabs/client@1.0.0-rc.0

## 0.14.3

### Patch Changes

- a85e24d: add multimodal_message WebSocket event
- Updated dependencies [a85e24d]
  - @elevenlabs/client@0.15.2

## 0.14.2

### Patch Changes

- Updated dependencies [7368ccd]
  - @elevenlabs/client@0.15.1

## 0.14.1

### Patch Changes

- Updated dependencies [3a2d602]
  - @elevenlabs/client@0.15.0

## 0.14.0

### Minor Changes

- 5a9d468: Reduce audio chunk length from 250ms to 100ms for lower latency

### Patch Changes

- Updated dependencies [23ed493]
- Updated dependencies [5a9d468]
  - @elevenlabs/client@0.14.0

## 0.14.0-beta.0

### Minor Changes

- b559f42: Reduce audio chunk length from 250ms to 100ms for lower latency

### Patch Changes

- Updated dependencies [b559f42]
  - @elevenlabs/client@0.14.0-beta.0

## 0.13.1

### Patch Changes

- Updated dependencies [73cbdae]
  - @elevenlabs/client@0.13.1
