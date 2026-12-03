---
"@elevenlabs/convai-widget-core": minor
"@elevenlabs/convai-widget-embed": minor
---

Add a `start-collapsed` option (`start_collapsed` in the widget config): `never` (default), `mobile` for screens under 768px wide, or `always`. The launcher starts as just the agent's logo. Tapping the logo opens the full launcher, or the chat directly when chat is the only choice, and closing that chat goes back to the logo. The collapsed logo of a `dismissible` widget also opens the chat directly when chat is the only choice.
