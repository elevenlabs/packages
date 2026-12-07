---
"@elevenlabs/react-native": patch
---

Stop the native audio session when a voice session fails to start after the session was started, so a failed start leaves no active audio session behind.
