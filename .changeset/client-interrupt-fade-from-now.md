---
"@elevenlabs/client": patch
---

Fade the agent's voice out from the moment the user interrupts, over 150 ms. The fade used to be timed from when the last audio chunk arrived, so audio received ahead of playback cut out at once instead of fading.
