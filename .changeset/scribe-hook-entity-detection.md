---
"@elevenlabs/react": minor
---

Add the `entityDetection` option to `useScribe()`, as a hook option and as a `connect()` option. Detected entities are passed to the new `onCommittedTranscriptEntities` callback and attached to the matching entry in `committedTranscripts` as `entities`. Cannot be combined with `transcriptEdit`.

Redacted text that arrives after a reconnect is now attached to the new session's entry instead of an earlier entry with the same text.
