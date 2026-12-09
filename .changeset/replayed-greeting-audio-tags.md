---
"@elevenlabs/convai-widget-core": patch
"@elevenlabs/convai-widget-embed": patch
---

Keep audio tags out of a voice-capable agent's greeting when a persistent chat is restored after a reload or page change. The restored greeting showed tags such as `[happy]` that the widget had hidden before the reload.
