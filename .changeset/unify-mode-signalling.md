---
"@elevenlabs/client": patch
---

Voice conversations now take speaking and listening changes from one source for both WebSocket and WebRTC. `onModeChange` moves from `BaseConnection` to `WebRTCConnection`, the only connection that used it.
