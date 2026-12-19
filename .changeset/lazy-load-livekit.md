---
"@elevenlabs/client": minor
---

Load `livekit-client` only when a WebRTC session starts. Apps that use WebSocket, text-only or Scribe sessions no longer download it when their bundler splits dynamic imports: a Vite app that imports `Conversation` drops from 595 kB (156 kB gzipped) to 69 kB (20 kB gzipped) of initial JavaScript. WebRTC sessions fetch it in parallel with the conversation token, and the public API is unchanged.
