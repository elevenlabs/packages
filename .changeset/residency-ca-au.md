---
"@elevenlabs/client": minor
"@elevenlabs/react": patch
"@elevenlabs/convai-widget-core": minor
---

Add the `ca-residency` and `au-residency` server locations for the Canada and Australia data residency environments. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept them. Before this change the values fell back to `us`.
