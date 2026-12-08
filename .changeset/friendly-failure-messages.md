---
"@elevenlabs/convai-widget-core": patch
"@elevenlabs/convai-widget-embed": patch
---

Explain every conversation failure in plain language instead of showing the raw technical reason, which is still logged to the console.

- A conversation stopped by a guardrail shows "The agent can't help with this topic. Start a new conversation to continue."
- A connection that cannot be made or is lost, and a call that reaches its time limit, each have their own message.
- A persistent chat stopped by a guardrail or the time limit now ends with its message instead of pausing without one.
- Any other failure shows "An error occurred. Please try again in a moment." A reason the server words for the visitor, such as a daily limit, is still shown.
- A failed file upload no longer shows the browser's error text.
- A call that times out in the wait queue no longer brings the greeting and its buttons back above the "all agents are busy" message.

Adds the text contents keys `guardrail_triggered_title`, `connection_failed_title`, `connection_lost_title` and `time_limit_reached_title`, each with a matching `_description`, and `error_occurred_description`.
