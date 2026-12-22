---
"@elevenlabs/client": patch
---

Stop playing audio from an interrupted response in WebSocket voice sessions. Chunks from before the last interruption that arrive after it are now dropped, so they no longer cancel the fade-out and bring the old answer back.
