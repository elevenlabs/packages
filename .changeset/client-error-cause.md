---
"@elevenlabs/client": patch
---

Errors thrown when a worklet module fails to load, or when fetching a WebRTC conversation token fails, now keep the original error as `cause`, so the underlying failure stays available for debugging.
