---
"@elevenlabs/client": minor
"@elevenlabs/react": minor
"@elevenlabs/react-native": minor
"@elevenlabs/types": minor
---

Add `onAgentResponseMetadata({ metadata, event_id })`, called with the metadata the agent's LLM attached to a response, such as a custom LLM's response metadata. The server sends it only when `agent_response_metadata` is enabled in the agent's client events. The event is still passed to `onDebug` as before. `@elevenlabs/types` gains the `agent_response_metadata` event.
