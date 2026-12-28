---
"@elevenlabs/convai-widget-core": patch
---

Stop adding a stray marker to the end of messages that contain `*`, `_` or `~~` inside code, such as `SELECT * FROM users`, or an asterisk between spaces, such as `2 * 3`.
