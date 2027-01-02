# @elevenlabs/client

## 1.45.0

### Minor Changes

- 9a30763: Add the `ca-residency` and `au-residency` server locations for the Canada and Australia data residency environments. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept them. Before this change the values fell back to `us`.

## 1.44.1

### Patch Changes

- 39211dc: Always close the connection, input and output when a voice session ends, even if platform cleanup fails first. On React Native this keeps the LiveKit room from staying connected when iOS fails to deactivate the audio session. The first teardown error is still rethrown.
- 3a9635f: Stop the Scribe microphone worklet from allocating on every audio block. It now collects samples in one reused buffer, so the audio rendering thread no longer builds up garbage that the browser has to collect in one long pause. In Firefox that pause stopped audio processing for about a second every few minutes when several Scribe microphones were open on one page. The PCM16 chunks sent to Scribe are unchanged.
- c12ab27: On the web, ending a voice session now always removes the visibility listener and releases the wake lock, even if detaching the input or output fails first. When several teardown steps fail, the error is an `AggregateError` with every failure, where the runtime supports it.

## 1.44.0

### Minor Changes

- 775387b: Add the `sg-residency` server location for the Singapore data residency environment. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept it. Before this change the value fell back to `us`.

## 1.43.0

### Minor Changes

- c431667: Add `splitAudioTags` to `@elevenlabs/client`, which splits agent text into plain text and audio tag parts. The widget now styles audio tags with it, so the client owns the one audio tag pattern used for both stripping and styling.

### Patch Changes

- f94c8f0: Resume agent audio when the browser suspends or interrupts playback, retrying on the next tap or key press.

## 1.42.1

### Patch Changes

- 94a7556: Upgrade `livekit-client` to 2.26.2, which fixes media subscription breaking in Chrome 160.

## 1.42.0

### Minor Changes

- 52056ca: When the agent allows it, a voice call resumed after a page navigation continues the same conversation. The offer to resume ends after two minutes and shows the end of the call. Adds a `resumeOnly` option to `persistentSession`.

## 1.41.0

### Minor Changes

- e5eba4a: Add a `gainDb` TTS override to the client and an `override-gain-db` attribute to the widget.

### Patch Changes

- Updated dependencies [e5eba4a]
  - @elevenlabs/types@0.34.0

## 1.40.1

### Patch Changes

- 06c497e: A client tool passed to both `ConversationProvider` and `startSession` (or `useConversation`) is no longer composed with its namesake. The `startSession` tool now replaces the provider one, so the agent receives its real result, or an error when it throws, instead of "Client tool execution successful.". Event callbacks are still composed as before.

## 1.40.0

### Minor Changes

- ec8d760: Add `onAgentResponseMetadata({ metadata, event_id })`, called with the metadata the agent's LLM attached to a response, such as a custom LLM's response metadata. The server sends it only when `agent_response_metadata` is enabled in the agent's client events. The event is still passed to `onDebug` as before. `@elevenlabs/types` gains the `agent_response_metadata` event.

### Patch Changes

- Updated dependencies [ec8d760]
  - @elevenlabs/types@0.33.0

## 1.39.2

### Patch Changes

- f18e042: The `environment` session option is now sent as `environment` on the `conversation_initiation_client_data` message, the field the agent's environment variables resolve against. It is still added to the WebSocket URL and the conversation-token URL as before.

## 1.39.1

### Patch Changes

- 384df64: Fade the agent's voice out from the moment the user interrupts, over 150 ms. The fade used to be timed from when the last audio chunk arrived, so audio received ahead of playback cut out at once instead of fading.

## 1.39.0

### Minor Changes

- b309f8e: Add `onAgentSpeakerChange(voiceId)`, called when audio in a different voice starts playing. Interrupted audio never reports its voice. On WebRTC it is called when the server announces the speaker. `@elevenlabs/types` gains the `agent_speaker` event.
- a5fde30: Add `withAvatarAspectRatio(options, aspectRatio)` to the experimental `./experimental` subpath. It asks for the session's avatar video in `"16:9"`, `"9:16"` or `"1:1"`, which the avatar renders where its model supports that shape. These exports may change in any release.

### Patch Changes

- f4655f1: Release the microphone promptly when a device switch outlives the session.
- Updated dependencies [b309f8e]
  - @elevenlabs/types@0.32.0

## 1.38.0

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

- bca0531: Release the microphone when a voice session ends while `changeInputDevice()` is still waiting for the new device.
- 232f21c: A client tool call for a tool that isn't in `clientTools` is now always answered with an error `client_tool_result`, including when `onUnhandledClientToolCall` is set. Previously, setting that callback stopped the result from being sent, leaving the agent waiting on a tool call nothing would answer. `onUnhandledClientToolCall` is still called, and still replaces the `onError` report.
- 12bec81: Wait for the agent to join the room before sending conversation initiation data over WebRTC. Pass `webRtc: { waitForAgent: false }` to opt out.
- Updated dependencies [194bf33]
  - @elevenlabs/types@0.31.0

## 1.37.1

### Patch Changes

- 9bbf514: Ended voice sessions release the output audio element and worklet port, so Chromium can collect them after the session closes. The microphone worklet port is closed as well.

## 1.37.0

### Minor Changes

- 7eedbeb: Sync the conversation initiation types with the published AsyncAPI spec and expose the new overrides, including the prompt knowledge base, on the session config.

### Patch Changes

- d88d47f: Fix `stripAudioTags` leaving doubled spaces, or a space before punctuation or a newline, where a tag was removed mid sentence.
- 5c7e913: Fix static and echo during Firefox agent playback. The output audio context is created at the agent's sample rate, and audio is resampled only when that context actually runs at a different rate.
- e1a5a46: Fix `sendUserActivity` so it keeps sending `user_activity` about once a second while the user types, instead of only once at the start. The internal `throttle` no longer restarts its window on every suppressed call.
- de331bc: Fix microphone audio being sent at the wrong sample rate when the browser can't capture at the agent's input rate (for example Firefox on a WebSocket session). Starting a voice session now waits for the input resampler to be ready, drops microphone audio until then, and fails with an error if the resampler can't be created, instead of sending audio at the device rate.
- Updated dependencies [7eedbeb]
  - @elevenlabs/types@0.30.0

## 1.36.1

### Patch Changes

- a6bbdee: WebRTC sessions that end because the LiveKit connection failed now reach `onDisconnect` with `reason: "error"` instead of `reason: "agent"`. This covers rooms that close for a failure reason such as `SIGNAL_CLOSE`, `CONNECTION_TIMEOUT`, `MEDIA_FAILURE` or `AGENT_ERROR`, and the agent dropping out of the room while LiveKit is reconnecting. Rooms the server closes on purpose, and an agent that leaves a connected room, are still reported as `reason: "agent"`.

## 1.36.0

### Minor Changes

- a2d3513: Add experimental avatar video under the `./experimental` subpath. Call `enableAvatarVideo()` to request an avatar, then read its video track with `onAvatarVideoTrack(conversation, callback)` or, in React, `useAvatarVideoTrack()`. While the avatar is in a WebRTC call, the SDK plays its audio and follows its speech. If it leaves, the call continues on the agent's voice. These exports may change in any release.

### Patch Changes

- a2d3513: Apply the volume from `setVolume` to WebRTC audio that starts playing after it was set.

## 1.35.0

### Minor Changes

- 3d1c8ef: Type the existing `overrides.tts.modelId` from the spec. `@elevenlabs/types` now declares the documented ElevenAgents TTS models (`eleven_turbo_v2`, `eleven_turbo_v2_5`, `eleven_flash_v2`, `eleven_flash_v2_5`, `eleven_multilingual_v2`, `eleven_v3_conversational`, `eleven_v4`, `eleven_v4_turbo`) as `ConversationConfigOverrideTtsModelId`, and `@elevenlabs/client` suggests them when setting `modelId`. Any other string is still accepted so that newly released or deprecated models are never rejected by the compiler, but the API may reject ids outside the documented list at runtime. `model_id` is only added to `conversation_config_override.tts` when `modelId` is provided.

### Patch Changes

- Updated dependencies [3d1c8ef]
  - @elevenlabs/types@0.29.0

## 1.34.0

### Minor Changes

- 29f9b8e: Add the `entityRedaction` and `entityRedactionMode` options to `Scribe.connect()` and dispatch the new `redacted_transcript` server message:
  - `entityRedaction`: redact entities from committed transcripts. Accepts the same values as `entityDetection` (`"all"`, a category, a specific entity type, or a list), sent as repeated `entity_redaction` query params. Cannot be combined with `transcriptEdit`.
  - `entityRedactionMode` (`EntityRedactionMode`): how redacted entities are marked, `"redacted"` (`{REDACTED}`), `"entity_type"` (`{NAME}`) or `"enumerated_entity_type"` (`{NAME_0}`, the server default). Sent as the `entity_redaction_mode` query param only when set.
  - `redacted_transcript` (`RealtimeEvents.REDACTED_TRANSCRIPT`), carrying the committed `text` and its `redacted_text` (`RedactedTranscriptMessage`). It is sent after its committed transcript, in commit order; partial and committed transcripts stay unredacted.
  - `useScribe()` accepts the same `entityRedaction` and `entityRedactionMode` options, exposes an `onRedactedTranscript` callback and attaches the redacted text to the matching entry in `committedTranscripts` as `redactedText`.

- 6dab091: `stripAudioTags` now removes audio tags written in any language, such as `[차분]` or `[穏やかに]`, not only tags made of English letters.

### Patch Changes

- Updated dependencies [29f9b8e]
  - @elevenlabs/types@0.28.0

## 1.33.0

### Minor Changes

- 23e10c4: Add a `cloneStrength` TTS override to the client and an `override-clone-strength` attribute to the widget.

### Patch Changes

- Updated dependencies [23e10c4]
- Updated dependencies [4b2b8e5]
  - @elevenlabs/types@0.27.0

## 1.32.1

### Patch Changes

- e92f62e: Fix the start of the agent's first message playing too fast and too high when the browser can't use the agent's sample rate. Starting a voice session now waits for the output resampler to be ready, and fails with an error (closing the microphone) if it can't be created, instead of playing audio at the wrong rate.

## 1.32.0

### Minor Changes

- 695dadc: Self-hosted worklets (`workletPaths`) are now checked against the installed version of the client. Each worklet registers its processor under a name that includes a hash of its source, so a copy from another release now fails at session start with an error naming the worklet and path, instead of running mismatched audio code. Because self-hosted worklets are deployed separately from the client, this ensures the worklet that loads matches what the client expects of it; previously a mismatched copy could load and play audio while silently misbehaving. Re-copy the files from `@elevenlabs/client/worklets/*` when upgrading.

## 1.31.0

### Minor Changes

- 8ed0b79: Emit a per-connection `RealtimeEvents.AUDIO_STARTED` event once after the first microphone audio frame is sent, distinguishing an open transcription session from one that has begun sending audio.
- 93991e2: Add `overrides.tts.modelId` support to the client so a per-conversation TTS model override can be sent as `tts.model_id` via `conversation_initiation_client_data`.

### Patch Changes

- Updated dependencies [93991e2]
  - @elevenlabs/types@0.26.0

## 1.30.0

### Minor Changes

- 3855a41: Add an opt-in `stripAudioTags` session option that removes expressive audio tags such as `[laughs]` from agent messages passed to `onMessage` and `onAgentResponseCorrection`, and export the `stripAudioTags` helper. Stripped text no longer lines up character-for-character with `onAudioAlignment` timings, so leave the option off if you rely on them.

## 1.29.0

### Minor Changes

- dca95fb: Add an `onAudioAlignmentPlayback` callback, called with `{ event_id, alignment }` when an aligned audio chunk starts playing, for syncing text with speech. It is not called on WebRTC connections.

## 1.28.0

### Minor Changes

- bac5c96: Add the experimental `persistentSession` session option for resumable text conversations over WebSocket, and the `onConversationHistory` callback for the transcript rows the server replays on resume. WebSocket sessions now also emit `onConversationMetadata`.

### Patch Changes

- Updated dependencies [bac5c96]
  - @elevenlabs/types@0.25.0

## 1.27.0

### Minor Changes

- 050aeea: Add a `previousText` option to `Scribe.connect()` and `useScribe()` in microphone mode. It is sent with the first microphone audio chunk to give the model context, such as existing document text, for casing, punctuation and sentence continuation.

### Patch Changes

- 7f316ec: Pass `libsampleratePath` to `MediaDeviceOutput` so output resampling uses the custom libsamplerate bundle path, matching `MediaDeviceInput`.

## 1.26.0

### Minor Changes

- 33a5042: Add the `transcriptEdit` option to `Scribe.connect()` and dispatch the new `edited_transcript` server message:
  - `transcriptEdit`: a natural-language instruction applied to each committed transcript (max 2000 characters), sent as the `transcript_edit` query param. Cannot be combined with `entityDetection`.
  - `edited_transcript` (`RealtimeEvents.EDITED_TRANSCRIPT`), carrying the committed `text` and its `edited_text` (`EditedTranscriptMessage`). `edited_text` equals `text` when the instruction changed nothing.
  - `useScribe()` accepts the same `transcriptEdit` option, exposes an `onEditedTranscript` callback and attaches the edited text to the matching entry in `committedTranscripts` as `editedText`.

### Patch Changes

- 32358cc: Export the `MessagePayload` type from the package root so consumers can type `onMessage` handlers.
- e2d1ac7: Expose stable response IDs for agent messages and use them to prevent a reply
  from rendering twice when it is resent during a turn, while retaining
  compatibility with older orchestrators.
- Updated dependencies [e2d1ac7]
- Updated dependencies [33a5042]
  - @elevenlabs/types@0.24.0

## 1.25.0

### Minor Changes

- de2f863: Re-export the `MessageAttachment` type from the package entry point so consumers can `import type { MessageAttachment } from "@elevenlabs/client"` instead of deriving it from the `onMessage` callback signature.

## 1.24.0

### Minor Changes

- afd2170: Forward the optional `attachments` field (url, name, mime_type) from the `agent_response` client event into the `onMessage` payload, so consumers can render files attached to agent messages, e.g. relayed from a human agent reply.
- aad288c: Add an optional `webRtc.singlePeerConnection` session option for WebRTC connections. Set it to `false` to force LiveKit's dual peer connection path, which restores the microphone request timing used before livekit-client began defaulting to the v1 join protocol. Leaving it unset keeps livekit-client's own default.

### Patch Changes

- Updated dependencies [afd2170]
  - @elevenlabs/types@0.23.0

## 1.23.0

### Minor Changes

- f94ef6d: Add `fileIds` to `sendMultimodalMessage` and dual-send `file` + `files` on the wire.

### Patch Changes

- Updated dependencies [f94ef6d]
  - @elevenlabs/types@0.22.1

## 1.22.0

### Minor Changes

- b60d460: Draw rich content alongside the first message, and echo button taps back to the
  server.

  A `first_message_rich_content` entry on the widget config is painted with the
  first message before any connection exists, so a text-only widget shows its
  buttons on a cold start. Tapping one starts the conversation with that button's
  message, the same way typing into the input does — previously a button was
  disabled until connected, which left a first-message button waiting for the
  session it would itself begin.

  A row the customer has already answered is retired rather than left sitting in
  the transcript. Whether a component does this is per-component, so display
  components can later stay and merely de-emphasise instead of disappearing.

  `sendUserMessage` accepts an optional attribution (`richContentId`) that rides
  the `user_message` event as `rich_content_id`; the widget sends it automatically
  when a button is tapped, on both the mid-conversation and conversation-starting
  paths. It names the row the button belonged to rather than the button itself —
  given the row, the message text says which button was pressed. Purely additive:
  servers that predate the field ignore it, and the message text alone remains
  what the agent acts on.

- be9cb0c: Add support for the `external_agent_disconnected` client event. The client SDK exposes a new `onExternalAgentDisconnected` callback, and the widget leaves external-agent mode (and clears the typing indicator) when the external human agent disconnects and the AI agent resumes control.
- dce9815: Add an `onMCPToolApprovalRequest` handler option, which decides MCP tool calls that arrive in the `awaiting_approval` state and sends the approval result for you. Each `tool_call_id` is answered at most once; a handler that rejects or resolves to a non-boolean is reported through `onError` and denied, and a decision that arrives after the call left `awaiting_approval` or the session ended is dropped rather than sent. The handler receives an `AbortSignal` so approval UI can dismiss itself when that happens.

### Patch Changes

- ce34dbc: Publish the configured `inputDeviceId` when a WebRTC session starts, instead of the browser's default microphone. The mic was enabled with LiveKit's `setMicrophoneEnabled(true)`, which always captures the default device, so the selected device only drove the local level meter while the agent received a wrong or silent track. `changeInputDevice` now also acquires the new track before stopping the old one, so a failed re-acquire leaves the current microphone live instead of tearing it down.
- ce34dbc: Keep a muted WebRTC session muted across an input device change. `changeInputDevice` published the newly captured track without reapplying the session's mute state, so a user who switched microphones while muted kept sending audio to the agent while `isMuted()` and the volume meter still reported muted. The new track is now muted before it is published.
- 79a9d4f: Fail WebRTC session setup when the conversation initiation payload cannot be
  published, instead of resolving onto a session the server never initialized.

  `WebRTCConnection.create()` sent `conversation_initiation_client_data` through
  the same best-effort path as ordinary messages, which returns early when the
  room is no longer connected and swallows a `publishData()` rejection. Setup
  could therefore succeed, and `onConnect` fire, while the room and microphone
  stayed live for a conversation that was never initialized. The mandatory
  initiation send now surfaces those failures so the existing `create()` error
  path disconnects the room and reports the failure to the caller. Mid-session
  sends remain best effort.

- Updated dependencies [b60d460]
- Updated dependencies [be9cb0c]
  - @elevenlabs/types@0.22.0

## 1.21.0

### Minor Changes

- eea19d2: Add support for the `context_usage` server event via a new `onContextUsage` callback. The event is emitted after each completed agent turn and reports `{ event_id, model, context_tokens, context_limit_tokens }`, where `context_tokens` is the prompt size of the turn's last LLM generation and `context_limit_tokens` is that model's maximum context window — useful for surfacing how close a long conversation is to the context limit.

### Patch Changes

- e3d1c40: Resolve React Native via the `react-native` export condition instead of sniffing globals, and let platform entry points inject the setup guidance shown when nothing is registered.
- Updated dependencies [eea19d2]
  - @elevenlabs/types@0.21.1

## 1.20.0

### Minor Changes

- d73eca4: Add an optional `webRtc.iceTransportPolicy` session option for WebRTC connections. Set to `"relay"` to restrict ICE to TURN relay candidates, for networks that drop direct UDP flows, without patching the global `RTCPeerConnection`.

## 1.19.1

### Patch Changes

- a82a0c5: Point React Native users at `@elevenlabs/react-native` when no voice session setup strategy is registered, instead of suggesting the browser entry point.
- 118fd04: Pass `workletPaths` through on the WebRTC connection path, so self-hosted AudioWorklet files are used for output capture instead of falling back to `blob:`/`data:` URLs under a strict CSP.
- f4c5588: Key the worklet module cache by the requested source as well as the worklet name, so a self-hosted `workletPaths` entry is no longer served an inlined `blob:` URL cached by an earlier load.

## 1.19.0

### Minor Changes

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

### Patch Changes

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
  - @elevenlabs/types@0.21.0

## 1.18.0

### Minor Changes

- 93cf08c: Add the experimental `rich_content` event types and an `onRichContent` callback,
  called when the agent sends a component for the client to display, such as an
  item card. The callback receives `{ rich_content_id, component, props, event_id }`
  and nothing is sent back, so the agent's turn does not wait on the client.

  This backs the embedded widget, which is the only client the server offers
  components to today, so the callback does not fire for other consumers. Treat
  `props` as agent-authored and untrusted when rendering it into a document.

- 1a1f440: Add `workletPaths.scribeAudioProcessor` to `Scribe.connect({ microphone })` so the Scribe audio worklet can be self-hosted, matching the existing `Conversation` `workletPaths` option. This lets strict CSPs (`script-src`/`script-src-elem` without `blob:`/`data:`) load the worklet from a same-origin URL instead of falling back to a blob or data URL.

  The generated worklet processors (including `scribeAudioProcessor.js`) are now also published as static assets under `@elevenlabs/client/worklets/*`, so bundlers can copy them into your own static assets and serve them under `script-src 'self'`.

- fb06e12: Add self-hosted orchestrator session support. Passing `orchestratorConfig` to `Conversation.startSession` routes the conversation WebSocket to a self-hosted (private deployment) orchestrator and sends the agent configuration at connection time, mirroring the Python SDK's `OnPremInitiationData`.

### Patch Changes

- 92e70c6: Fix conversation state consistency through disconnect:
  - `BaseConversation` now always reaches the `disconnected` status and fires `onDisconnect`, even when session teardown throws.
  - `ConversationProvider` no longer lets a late `onDisconnect` from a previous session clear a newer session's state, and no longer leaks unhandled rejections from `endSession()`.
  - `useConversationStatus` now reports `disconnected` as soon as teardown starts, instead of holding `connected` while the conversation was already released — consumers guarding conversation access with `status === "connected"` could previously crash during disconnect.

- Updated dependencies [93cf08c]
  - @elevenlabs/types@0.20.0

## 1.17.0

### Minor Changes

- a96f220: Add `enableLogging` option (`boolean`) to the Scribe realtime API, available on `Scribe.connect` and the `useScribe` hook. Setting it to `false` sends `enable_logging=false` on the WebSocket URL, which runs the session in zero retention mode so history features are unavailable for it. Zero retention mode may only be used by enterprise customers.

### Patch Changes

- Updated dependencies [a96f220]
  - @elevenlabs/types@0.19.0

## 1.16.0

### Minor Changes

- 139ed79: Add `onAgentReasoningResponsePart` callback to receive streaming reasoning response
  events from the agent. The callback receives `{ text, type, event_id }` where type
  is one of "start", "delta", or "stop".

### Patch Changes

- Updated dependencies [139ed79]
  - @elevenlabs/types@0.18.0

## 1.15.2

### Patch Changes

- 6b1f43d: Fix `onAudioAlignment` callback never firing on the WebRTC transport. The `WebRTCConnection` `DataReceived` handler dropped the entire `type: "audio"` JSON message because audio bytes flow over LiveKit audio tracks, but the same message carries the `alignment` metadata (chars + `char_start_times_ms` + `char_durations_ms`) — which got dropped along with it. Now audio messages are routed through `handleMessage` so `VoiceConversation.handleAudio` can surface alignment, then return before the audio_base_64 playback path (LiveKit still handles playback via the audio track).

## 1.15.1

### Patch Changes

- df7f31a: Scribe realtime now reports microphone setup failures through `RealtimeEvents.ERROR` instead of leaving an unhandled rejection. Generic local Scribe errors now use the same typed error payload as server errors.
- bb001b1: Release microphone resources when Scribe setup fails after capture starts.
- d8892fd: Guard `handleErrorEvent` against `error` messages that arrive without a populated `error_event` payload. Previously the handler read `event.error_event.error_type` directly, so a malformed error message threw an unhandled `TypeError: Cannot read properties of undefined (reading 'error_type')` from inside the message dispatcher. Because the `"error"` case is not wrapped in a try/catch, the throw escaped `onMessage` and crashed the consumer instead of surfacing through `onError`. The payload is now read defensively and always routed to `onError`.
- 0f12b01: Scribe realtime (microphone mode): release the microphone reliably on teardown.
  - Closing the connection while the async microphone setup is still resolving no longer leaks the `MediaStreamTrack`/`AudioContext`; the pipeline is torn down as soon as setup finishes.
  - A microphone frame that arrives after the socket is gone is now dropped instead of throwing `WebSocket is not connected`.
  - A server-initiated close now releases the microphone too, so consumers reacting to the `CLOSE` event without calling `close()` are not left with a live microphone.
  - An app-initiated `close()` that aborts a still-connecting socket no longer logs a spurious `WebSocket closed unexpectedly: 1006` / emits `ERROR`.

## 1.15.0

### Minor Changes

- f149d9d: Add a dedicated `onPing` callback that surfaces `ping` events (including the estimated `ping_ms`) to consumers. The SDK still replies to pings with a `pong` automatically; the callback is informational, useful for e.g. reporting connection latency. Also clarifies the documentation for `ping_ms`: "Estimated ping in milliseconds, based on previous ping/pong timing."

### Patch Changes

- Updated dependencies [f149d9d]
  - @elevenlabs/types@0.17.1

## 1.14.1

### Patch Changes

- Updated dependencies [d52d5f6]
  - @elevenlabs/types@0.17.0

## 1.14.0

### Minor Changes

- 2277139: Allow `sendFeedback` to clear feedback by passing `null`. `sendFeedback(like, eventId?)` now accepts `null` as the first parameter; when passed it sends `score: null` to clear the feedback on that event, allowing users to remove their like/dislike rating.

### Patch Changes

- Updated dependencies [2277139]
  - @elevenlabs/types@0.16.0

## 1.13.0

### Minor Changes

- 44336a2: Allow `sendFeedback` to target a past message by `event_id`. `sendFeedback(like, eventId?)` now accepts an optional event id; when provided it rates that specific message, and when omitted it rates the latest agent turn.

  `canSendFeedback` now reflects whether the conversation is connected rather than whether the latest turn is unrated, so feedback can be sent for any message (including re-rating) while the session is live.

## 1.12.1

### Patch Changes

- 71bc3d5: Expose the file upload helper from the internal Unity entrypoint.

## 1.12.0

### Minor Changes

- c086dad: Add `overrides.asr.keywords` support to the browser client so per-conversation ASR keyword biasing can be sent via `conversation_initiation_client_data`.
- bce3fac: Expose includeLanguageDetection for realtime Scribe sessions, including React useScribe support for requesting and reading detected language metadata.

### Patch Changes

- Updated dependencies [c086dad]
  - @elevenlabs/types@0.15.0

## 1.11.2

### Patch Changes

- 8b362c9: Expose the remaining Unity bridge connection exports from `@elevenlabs/client/internal/unity` so consumers can avoid importing the browser entrypoint.

## 1.11.1

### Patch Changes

- Updated dependencies [2cc82d2]
  - @elevenlabs/types@0.14.1

## 1.11.0

### Minor Changes

- 062d715: Add `@elevenlabs/client/internal/unity` sub-path export for the Unity SDK's WebGL bridge.
  - New `./internal/unity` entrypoint exposing `MediaDeviceInput`, `MediaDeviceOutput`, `attachInputToConnection`, `attachConnectionToOutput`, and `setWebRTCAudioAdapterFactory` as runtime values, plus `WebRTCAudioAdapter`, `AnalysisResult`, `MediaDeviceInputConfig`, `MediaDeviceOutputConfig`, and `WebRTCConnectionConfig` as type-only exports.
  - New named type aliases `MediaDeviceInputConfig`, `MediaDeviceOutputConfig`, and `WebRTCConnectionConfig` (the last replaces the previous `ConnectionConfig`, which is kept as a deprecated alias).

## 1.10.0

### Minor Changes

- fdad576: Add support for external_agent_joined and agent_typing events.

  These events are send when an external agent takes over from the ai agent,
  and when an agent is currently typing, respectively.

  Show an "Agent is typing ..." indicator when the external agent is typing.

## 1.9.0

### Minor Changes

- d1cadcd: Make microphone input chunk duration configurable via `inputChunkDurationMs` (default 25ms).

## 1.8.1

### Patch Changes

- a9dcb56: Fix iOS Safari dropping the first message's audio on WebSocket voice sessions.

  iOS Safari blocks `HTMLAudioElement` autoplay (including elements fed by `MediaStreamDestination`) when the underlying `AudioContext` wasn't started synchronously inside a user gesture, and additionally needs the audio element to have an explicit `play()` call against a non-empty playback graph. The web setup chain awaits `getUserMedia`, the connection handshake, and the audio worklet load before `MediaDeviceOutput` would have created its `AudioContext`, so by then the gesture is already consumed. The first agent message would arrive into a suspended context and never play; subsequent messages worked because the mic capture had reactivated iOS's audio session by then.

  The fix has two parts:
  - On import, the web entry point installs capture-phase `touchstart`/`touchend`/`click` listeners on `document`. The first user interaction creates and unlocks an `AudioContext` (silent `BufferSource.start(0)` + `resume()`) and stashes it for the next session. The stash auto-discards after 30s if no session starts. Capture-phase is needed because the convai widget awaits a terms-modal promise between the user's tap and `Conversation.startSession`, which would otherwise consume the gesture before any session code runs.
  - After the worklet is wired up, `MediaDeviceOutput` on iOS posts ~100ms of silence to the worklet and explicitly calls `audioElement.play()` to prime the MediaStream → HTMLAudioElement pipeline.

  Non-iOS is unchanged: it still lazily creates the context with the requested sample-rate constraint and does not register the document listeners.

  WebRTC voice sessions are unaffected by this change.

## 1.8.0

### Minor Changes

- 796ade1: Replace DOM `Event`/`CloseEvent` constructors in `DisconnectionDetails` with a platform-agnostic `DisconnectionContext` type. The `context` property on disconnection details is now `{ type: string; reason?: string; code?: number }` instead of a DOM event object. This fixes runtime failures on React Native where `Event` and `CloseEvent` constructors are not available.

## 1.7.1

### Patch Changes

- ae50508: Pin livekit-client to 2.16.1 and force dual peer connection (v0) path to fix WebRTC connection failures with newer livekit-client versions whose join protocol is incompatible with the ElevenLabs LiveKit server.
- Updated dependencies [fa64593]
  - @elevenlabs/types@0.14.0

## 1.7.0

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
  - @elevenlabs/types@0.13.0

## 1.6.0

### Minor Changes

- 84ec003: Add native mute/unmute support to Scribe realtime STT integration. `RealtimeConnection` now exposes `mute()`, `unmute()`, and `isMuted`. The `useScribe` React hook surfaces these as `isMuted` state with `mute()` and `unmute()` callbacks.
- 3b40bda: Add an `onAgentResponseCorrection` callback for agent response correction events.

### Patch Changes

- Updated dependencies [3b40bda]
  - @elevenlabs/types@0.12.0

## 1.5.0

### Minor Changes

- 8c6213f: Add optional `contextId` to `sendContextualUpdate` for deduplicating contextual updates

### Patch Changes

- 1153428: Add `llm` to the typed agent prompt override for conversation sessions.
- Updated dependencies [8c6213f]
- Updated dependencies [1153428]
  - @elevenlabs/types@0.11.0

## 1.4.0

### Minor Changes

- a8c2d5d: Add `keyterms` option (`string[]`) to the Scribe realtime API. Biases the model towards specific terms (max 50 keyterms, each up to 20 chars), passed as repeated query params on the WebSocket URL.
- a8c2d5d: Add `noVerbatim` option (`boolean`) to the Scribe realtime API. When enabled, removes filler words, false starts, and disfluencies from transcripts.

### Patch Changes

- 3a9d14a: Fix interruptions cutting off some agent audio for audio that arrived in less than 2 seconds after an interruption
- Updated dependencies [a8c2d5d]
- Updated dependencies [a8c2d5d]
  - @elevenlabs/types@0.10.0

## 1.3.1

### Patch Changes

- 748cbe0: Fix tool call sound interrupting agent

## 1.3.0

### Minor Changes

- 606d018: Introduced support for the upload conversation file endpoint

## 1.2.1

### Patch Changes

- 4237f72: Fix conversation startup readiness so `onConnect` runs after the session is marked connected and React has synchronized `conversationRef`. Also expose and forward `onConversationCreated` for consumers that need the created `Conversation` instance before `onConnect`.

## 1.2.0

### Minor Changes

- 0d5c368: Fix getInputVolume/getOutputVolume returning 0 in React Native by adding native volume providers using LiveKit's RMS and multiband FFT processors.

  **Breaking:** `getByteFrequencyData()` now returns data focused on the human voice range (100-8000 Hz) instead of the full spectrum (0 to sampleRate/2). On web, `getVolume()` is also computed from this range. The deprecated `getAnalyser()` method still provides direct access to the raw `AnalyserNode` for consumers needing full-spectrum data.

## 1.1.2

### Patch Changes

- 50ea6ef: fix: use explicit .js extensions in ESM imports for Node.js compatibility

  Switch `moduleResolution` from `bundler` to `nodenext` and add `.js` extensions to all relative imports. The published packages use `"type": "module"` but the compiled output had extensionless imports, which breaks Node.js ESM resolution. Also add `"type": "module"` to `@elevenlabs/types`.

- Updated dependencies [50ea6ef]
  - @elevenlabs/types@0.9.1

## 1.1.1

### Patch Changes

- f29c44b: Expose `sendMultimodalMessage` in `useConversationControls` hook. Export `MultimodalMessageInput` type from `@elevenlabs/client`.

## 1.1.0

### Minor Changes

- 0b24a1a: Add client support for mocking tool responses in agent conversations.

### Patch Changes

- Updated dependencies [0b24a1a]
  - @elevenlabs/types@0.9.0

## 1.0.0

### Major Changes

- f174972: **Breaking:** `Input` class removed from exports; `VoiceConversation.input` is now private; `changeInputDevice()` returns `void`.

  The `Input` class is no longer exported. The `input` field on `VoiceConversation` is now private. `changeInputDevice()` returns `Promise<void>` instead of `Promise<Input>`.

  **Before:**

  ```ts
  import { Input } from "@elevenlabs/client";

  const input: Input = conversation.input;
  input.analyser.getByteFrequencyData(data);
  input.setMuted(true);

  const newInput: Input = await conversation.changeInputDevice(config);
  newInput.worklet.port.postMessage(…);
  ```

  **After:**

  ```ts
  import type { InputController } from "@elevenlabs/client";

  conversation.getInputByteFrequencyData(); // replaces input.analyser.getByteFrequencyData
  conversation.setMicMuted(true); // replaces input.setMuted

  await conversation.changeInputDevice(config); // return value dropped
  ```

  **Migration:**
  1. Replace `import { Input }` with `import type { InputController }` if you need the type.
  2. Replace `conversation.input.analyser.getByteFrequencyData(data)` with `conversation.getInputByteFrequencyData()`.
  3. Replace `conversation.input.setMuted(v)` with `conversation.setMicMuted(v)`.
  4. Drop the return value of `changeInputDevice()`.

- f174972: **Breaking:** `InputController` and `OutputController` interfaces are now exported; `Input` and `Output` class exports are replaced by these interfaces.

  **Before:**

  ```ts
  import { Input, Output } from "@elevenlabs/client";
  ```

  **After:**

  ```ts
  import type { InputController, OutputController } from "@elevenlabs/client";
  ```

- f174972: **Breaking:** `Conversation` is no longer a class — it is now a plain namespace object and a type alias for `TextConversation | VoiceConversation`.

  `instanceof Conversation` no longer compiles. Subclassing `Conversation` is no longer possible. The `startSession()` call is unchanged.

  **Before:**

  ```ts
  import { Conversation } from "@elevenlabs/client";

  // instanceof check compiled fine
  if (session instanceof Conversation) { … }

  // subclassing was possible
  class MyConversation extends Conversation { … }

  // startSession returned the class type
  const session: Conversation = await Conversation.startSession(options);
  ```

  **After:**

  ```ts
  import { Conversation } from "@elevenlabs/client";
  import type {
    Conversation,
    TextConversation,
    VoiceConversation,
  } from "@elevenlabs/client";

  // startSession call is unchanged
  const session: Conversation = await Conversation.startSession(options);

  // Narrow using the concrete types or duck-typing instead of instanceof
  if ("changeInputDevice" in session) {
    // session is VoiceConversation
  }
  ```

  **Migration:**
  1. Remove `instanceof Conversation` checks. Narrow on `TextConversation` or `VoiceConversation` using `"changeInputDevice" in session` (voice) or duck-typing on the methods you need.
  2. Remove any subclasses of `Conversation` — implement the `BaseConversation` interface directly or compose instead.
  3. The `startSession()` call is unchanged and requires no migration.

- 1dc66aa: **Breaking:** The default `connectionType` is now inferred from the conversation mode instead of always defaulting to `"websocket"`.
  - **Voice conversations** (default) now use `"webrtc"` by default
  - **Text-only conversations** (`textOnly: true`) use `"websocket"` by default

  Users who previously relied on the implicit `"websocket"` default for voice conversations and need to keep using WebSocket must now explicitly set `connectionType: "websocket"`.

  `connectionType` is now optional on `PublicSessionConfig` (when using `agentId`).

- f174972: **Breaking:** `Output` class removed from exports; `VoiceConversation.output` is now private; `changeOutputDevice()` returns `void`.

  The `Output` class is no longer exported. The `output` field on `VoiceConversation` is now private. `changeOutputDevice()` returns `Promise<void>` instead of `Promise<Output>`.

  **Before:**

  ```ts
  import { Output } from "@elevenlabs/client";

  const output: Output = conversation.output;
  output.gain.gain.value = 0.5;
  output.analyser.getByteFrequencyData(data);
  output.worklet.port.postMessage({ type: "interrupt" });

  const newOutput: Output = await conversation.changeOutputDevice(config);
  ```

  **After:**

  ```ts
  import type { OutputController } from "@elevenlabs/client";

  conversation.setVolume({ volume: 0.5 }); // replaces output.gain.gain.value
  conversation.getOutputByteFrequencyData(); // replaces output.analyser.getByteFrequencyData
  // interruption is handled internally by VoiceConversation

  await conversation.changeOutputDevice(config); // return value dropped
  ```

  **Migration:**
  1. Replace `import { Output }` with `import type { OutputController }` if you need the type.
  2. Replace `conversation.output.gain.gain.value = v` with `conversation.setVolume({ volume: v })`.
  3. Replace `conversation.output.analyser.getByteFrequencyData(data)` with `conversation.getOutputByteFrequencyData()`.
  4. Drop the return value of `changeOutputDevice()`.

- f174972: **Breaking:** `VoiceConversation.wakeLock` is now private.

  The `wakeLock` field is no longer accessible on `VoiceConversation`. It was always an internal detail for preventing screen sleep during a session and was never intended as stable public API.

  **Before:**

  ```ts
  const lock: WakeLockSentinel | null = conversation.wakeLock;
  if (lock) {
    await lock.release();
  }
  ```

  **After:** Wake lock lifecycle is managed entirely by `VoiceConversation`. There is no replacement — the lock is released automatically when the session ends. If you need to suppress wake locking entirely, pass `useWakeLock: false` in the session options.

  ```ts
  const conversation = await Conversation.startSession({
    // …
    useWakeLock: false, // opt out of wake lock management
  });
  ```

### Patch Changes

- 1dbda93: Return 0 from `getInputVolume()`/`getOutputVolume()` and empty `Uint8Array` from `getInputByteFrequencyData()`/`getOutputByteFrequencyData()` instead of throwing when no active conversation or analyser is available. This avoids forcing consumers (e.g., animation loops) to wrap every call in try-catch.
- a8883a1: Replace microbundle with rolldown for IIFE builds (client, react) and tsc-only builds (react-native). No public API changes — the CDN bundle format changes from UMD to IIFE.
- Updated dependencies [f743ffc]
  - @elevenlabs/types@0.8.0

## 0.16.0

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

  For the client to receive events, it must be enabled on the "Advanced" tab of the agent's settings.

- 2e37cd9: Add type discriminant property to `TextConversation` and `VoiceConversation`, enabling discriminated union narrowing. Add `startSession` overloads that narrow return type based on `textOnly` option.

### Patch Changes

- Updated dependencies [1b84231]
  - @elevenlabs/types@0.7.0

## 1.0.0-rc.1

### Patch Changes

- Updated dependencies [1838c82]
  - @elevenlabs/types@0.7.0-rc.0

## 1.0.0-rc.0

### Major Changes

- 81013c0: **Breaking:** `Input` class removed from exports; `VoiceConversation.input` is now private; `changeInputDevice()` returns `void`.

  The `Input` class is no longer exported. The `input` field on `VoiceConversation` is now private. `changeInputDevice()` returns `Promise<void>` instead of `Promise<Input>`.

  **Before:**

  ```ts
  import { Input } from "@elevenlabs/client";

  const input: Input = conversation.input;
  input.analyser.getByteFrequencyData(data);
  input.setMuted(true);

  const newInput: Input = await conversation.changeInputDevice(config);
  newInput.worklet.port.postMessage(…);
  ```

  **After:**

  ```ts
  import type { InputController } from "@elevenlabs/client";

  conversation.getInputByteFrequencyData(); // replaces input.analyser.getByteFrequencyData
  conversation.setMicMuted(true); // replaces input.setMuted

  await conversation.changeInputDevice(config); // return value dropped
  ```

  **Migration:**
  1. Replace `import { Input }` with `import type { InputController }` if you need the type.
  2. Replace `conversation.input.analyser.getByteFrequencyData(data)` with `conversation.getInputByteFrequencyData()`.
  3. Replace `conversation.input.setMuted(v)` with `conversation.setMicMuted(v)`.
  4. Drop the return value of `changeInputDevice()`.

- 81013c0: **Breaking:** `InputController` and `OutputController` interfaces are now exported; `Input` and `Output` class exports are replaced by these interfaces.

  **Before:**

  ```ts
  import { Input, Output } from "@elevenlabs/client";
  ```

  **After:**

  ```ts
  import type { InputController, OutputController } from "@elevenlabs/client";
  ```

- 81013c0: **Breaking:** `Conversation` is no longer a class — it is now a plain namespace object and a type alias for `TextConversation | VoiceConversation`.

  `instanceof Conversation` no longer compiles. Subclassing `Conversation` is no longer possible. The `startSession()` call is unchanged.

  **Before:**

  ```ts
  import { Conversation } from "@elevenlabs/client";

  // instanceof check compiled fine
  if (session instanceof Conversation) { … }

  // subclassing was possible
  class MyConversation extends Conversation { … }

  // startSession returned the class type
  const session: Conversation = await Conversation.startSession(options);
  ```

  **After:**

  ```ts
  import { Conversation } from "@elevenlabs/client";
  import type {
    Conversation,
    TextConversation,
    VoiceConversation,
  } from "@elevenlabs/client";

  // startSession call is unchanged
  const session: Conversation = await Conversation.startSession(options);

  // Narrow using the concrete types or duck-typing instead of instanceof
  if ("changeInputDevice" in session) {
    // session is VoiceConversation
  }
  ```

  **Migration:**
  1. Remove `instanceof Conversation` checks. Narrow on `TextConversation` or `VoiceConversation` using `"changeInputDevice" in session` (voice) or duck-typing on the methods you need.
  2. Remove any subclasses of `Conversation` — implement the `BaseConversation` interface directly or compose instead.
  3. The `startSession()` call is unchanged and requires no migration.

- 81013c0: **Breaking:** `Output` class removed from exports; `VoiceConversation.output` is now private; `changeOutputDevice()` returns `void`.

  The `Output` class is no longer exported. The `output` field on `VoiceConversation` is now private. `changeOutputDevice()` returns `Promise<void>` instead of `Promise<Output>`.

  **Before:**

  ```ts
  import { Output } from "@elevenlabs/client";

  const output: Output = conversation.output;
  output.gain.gain.value = 0.5;
  output.analyser.getByteFrequencyData(data);
  output.worklet.port.postMessage({ type: "interrupt" });

  const newOutput: Output = await conversation.changeOutputDevice(config);
  ```

  **After:**

  ```ts
  import type { OutputController } from "@elevenlabs/client";

  conversation.setVolume({ volume: 0.5 }); // replaces output.gain.gain.value
  conversation.getOutputByteFrequencyData(); // replaces output.analyser.getByteFrequencyData
  // interruption is handled internally by VoiceConversation

  await conversation.changeOutputDevice(config); // return value dropped
  ```

  **Migration:**
  1. Replace `import { Output }` with `import type { OutputController }` if you need the type.
  2. Replace `conversation.output.gain.gain.value = v` with `conversation.setVolume({ volume: v })`.
  3. Replace `conversation.output.analyser.getByteFrequencyData(data)` with `conversation.getOutputByteFrequencyData()`.
  4. Drop the return value of `changeOutputDevice()`.

- 81013c0: **Breaking:** `VoiceConversation.wakeLock` is now private.

  The `wakeLock` field is no longer accessible on `VoiceConversation`. It was always an internal detail for preventing screen sleep during a session and was never intended as stable public API.

  **Before:**

  ```ts
  const lock: WakeLockSentinel | null = conversation.wakeLock;
  if (lock) {
    await lock.release();
  }
  ```

  **After:** Wake lock lifecycle is managed entirely by `VoiceConversation`. There is no replacement — the lock is released automatically when the session ends. If you need to suppress wake locking entirely, pass `useWakeLock: false` in the session options.

  ```ts
  const conversation = await Conversation.startSession({
    // …
    useWakeLock: false, // opt out of wake lock management
  });
  ```

### Patch Changes

- ea66b5e: Replace microbundle with rolldown for IIFE builds (client, react) and tsc-only builds (react-native). No public API changes — the CDN bundle format changes from UMD to IIFE.

## 0.15.2

### Patch Changes

- a85e24d: add multimodal_message WebSocket event
- Updated dependencies [a85e24d]
  - @elevenlabs/types@0.6.1

## 0.15.1

### Patch Changes

- 7368ccd: Adds resampling to the output audio when the required sampling rate cannot be acquired

## 0.15.0

### Minor Changes

- 3a2d602: Propagate event_id through transcript and streaming callbacks. Refactor tool status from Map-based tracking to inline transcript entries with display-transcript utility.

### Patch Changes

- Updated dependencies [3a2d602]
  - @elevenlabs/types@0.6.0

## 0.14.0

### Minor Changes

- 5a9d468: Reduce audio chunk length from 250ms to 100ms for lower latency

### Patch Changes

- 23ed493: Normalize the `textOnly` option (passable both on the top-level and via the overrides object): Providing one will propagate to the other, with the top-level taking precedence, in case of conflict.
- Updated dependencies [f364f50]
  - @elevenlabs/types@0.5.0

## 0.14.0-beta.0

### Minor Changes

- b559f42: Reduce audio chunk length from 250ms to 100ms for lower latency

## 0.13.1

### Patch Changes

- 73cbdae: Fixed an issue where input audio would not get re-established after permission revocation. Now input audio is re-established and the agent can hear the user, when permissions are granted or when permissions are ready to be prompted while a conversation is active.
