---
"@elevenlabs/client": patch
---

Always close the connection, input and output when a voice session ends, even if platform cleanup fails first. On React Native this keeps the LiveKit room from staying connected when iOS fails to deactivate the audio session. The first teardown error is still rethrown.
