---
"@elevenlabs/client": patch
---

Encode and decode audio chunks with the native `Uint8Array.prototype.toBase64` and `Uint8Array.fromBase64` where the runtime supports them, which is much faster than building a binary string. Elsewhere the encoder now converts the buffer in chunks, so it no longer throws a `RangeError` for buffers larger than roughly 125 kB.
