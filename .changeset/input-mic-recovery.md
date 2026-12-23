---
"@elevenlabs/client": patch
---

Recover the microphone in WebSocket voice sessions after the browser suspends its audio context or mutes or ends its track, for example during a phone call on iOS. A failed reset after a permission change now calls `onError` once instead of twice. If the lost microphone was unplugged, recovery falls back to the default one. A `changeInputDevice` call made while the microphone is being recovered now waits for that to finish instead of being rejected.
