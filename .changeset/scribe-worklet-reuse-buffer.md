---
"@elevenlabs/client": patch
---

Stop the Scribe microphone worklet from allocating on every audio block. It now collects samples in one reused buffer, so the audio rendering thread no longer builds up garbage that the browser has to collect in one long pause. In Firefox that pause stopped audio processing for about a second every few minutes when several Scribe microphones were open on one page. The PCM16 chunks sent to Scribe are unchanged.
