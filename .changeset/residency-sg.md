---
"@elevenlabs/client": minor
"@elevenlabs/react": patch
"@elevenlabs/convai-widget-core": minor
---

Add the `sg-residency` server location for the Singapore data residency environment. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept it. Before this change the value fell back to `us`.
