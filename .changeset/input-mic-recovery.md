---
"@elevenlabs/client": patch
---

Recover the microphone in WebSocket voice sessions after the browser suspends its audio context or ends its track, for example during a phone call on iOS. A track muted during such an interruption is reopened on the next tap, while one muted on its own stays muted. A failed reset after a permission change now calls `onError` once instead of twice. If the lost microphone was unplugged, recovery falls back to the default one. After an unplug, the session stays on the default microphone until the app calls `changeInputDevice`, even if the old one is plugged back in. A `changeInputDevice` call made while the microphone is being recovered now waits for that to finish instead of being rejected.
