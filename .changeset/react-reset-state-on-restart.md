---
"@elevenlabs/react": patch
---

Reset `isMuted` and `mode` when a new session starts. Calling `endSession()` and `startSession()` back to back left `isMuted` at `true` while the new session's microphone was live, and `mode` at the previous session's value.
