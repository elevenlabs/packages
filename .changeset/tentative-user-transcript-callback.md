---
"@elevenlabs/client": minor
"@elevenlabs/react": minor
---

Add support for the `tentative_user_transcript` server event via a new `onTentativeUserTranscript` callback. While the user is still speaking, it receives `{ user_transcript, event_id }` with the interim transcript of the turn so far, so apps can show a live preview before the final transcript arrives through `onMessage`. The server sends these events only when `tentative_user_transcript` is enabled in the agent's client events. Previously they fell through to `onDebug`.
