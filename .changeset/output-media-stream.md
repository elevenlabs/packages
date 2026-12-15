---
"@elevenlabs/client": minor
"@elevenlabs/react": minor
---

Add `getOutputMediaStream()` to conversations and to `useConversationControls`. It returns a `MediaStream` carrying the agent's voice, for recording, custom processing or playback through your own player, without querying the SDK's hidden `<audio>` element. The stream ignores `setVolume`, so `setVolume({ volume: 0 })` mutes the built-in playback while the stream stays audible. Custom `OutputController` implementations can provide it through the new optional `getMediaStream()` method.
