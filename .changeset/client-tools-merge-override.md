---
"@elevenlabs/client": patch
"@elevenlabs/react": patch
---

A client tool passed to both `ConversationProvider` and `startSession` (or `useConversation`) is no longer composed with its namesake. The `startSession` tool now replaces the provider one, so the agent receives its real result, or an error when it throws, instead of "Client tool execution successful.". Event callbacks are still composed as before.
