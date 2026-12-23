---
"@elevenlabs/client": patch
---

When `inputDeviceId` is set, the microphone permission request at the start of a session now opens that device instead of the system default (asking for it the same way the main input does, so `ideal` on iOS and `exact` elsewhere, and falling back to the default only when that device is no longer available), so no other microphone (such as a nearby iPhone over Continuity) turns on while the session connects.
