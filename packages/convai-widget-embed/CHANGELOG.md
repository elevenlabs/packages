# @elevenlabs/convai-widget-embed

## 0.35.0

## 0.34.1

## 0.34.0

## 0.33.2

## 0.33.1

## 0.33.0

## 0.32.0

### Patch Changes

- 40702e3: Keep audio tags out of a voice-capable agent's greeting when a persistent chat is restored after a reload or page change. The restored greeting showed tags such as `[happy]` that the widget had hidden before the reload.
- 676fc00: With the side panel layout, a conversation resumed after a navigation or reload now waits in the launcher instead of reopening the panel over the new page.

## 0.31.2

### Patch Changes

- 818c7a7: Explain every conversation failure in plain language instead of showing the raw technical reason, which is still logged to the console.
  - A conversation stopped by a guardrail shows "The agent can't help with this topic. Start a new conversation to continue."
  - A connection that cannot be made or is lost, and a call that reaches its time limit, each have their own message.
  - A persistent chat stopped by a guardrail or the time limit now ends with its message instead of pausing without one.
  - Any other failure shows "An error occurred. Please try again in a moment." A reason the server words for the visitor, such as a daily limit, is still shown.
  - A failed file upload no longer shows the browser's error text.
  - A call that times out in the wait queue no longer brings the greeting and its buttons back above the "all agents are busy" message.

  Adds the text contents keys `guardrail_triggered_title`, `connection_failed_title`, `connection_lost_title` and `time_limit_reached_title`, each with a matching `_description`, and `error_occurred_description`.

## 0.31.1

## 0.31.0

### Patch Changes

- 7437ad0: Explain microphone problems in plain language when a call cannot start. A blocked, missing or busy microphone now shows what went wrong and how to fix it instead of the browser's raw reason (such as "Permission denied"), using six new text contents keys (`microphone_blocked_title`, `microphone_blocked_description`, and the same pair for `microphone_not_found` and `microphone_unavailable`). Error messages in the transcript are no longer red.

## 0.30.0

### Minor Changes

- e22360f: Add a `start-collapsed` option (`start_collapsed` in the widget config): `never` (default), `mobile` for screens under 768px wide, or `always`. The launcher starts as just the agent's logo. Tapping the logo opens the full launcher, or the chat directly when chat is the only choice, and closing that chat goes back to the logo. The collapsed logo of a `dismissible` widget also opens the chat directly when chat is the only choice.

## 0.29.1

## 0.29.0

## 0.28.1

## 0.28.0

## 0.27.1

## 0.27.0

## 0.26.0

### Patch Changes

- 3971c0f: Fix the widget staying hidden when always expanded is turned on after it has loaded.

## 0.25.2

## 0.25.1

## 0.25.0

## 0.24.1

## 0.24.0

## 0.23.0

## 0.22.2

## 0.22.1

## 0.22.0

## 0.21.6

## 0.21.5

## 0.21.4

## 0.21.3

## 0.21.2

## 0.21.1

## 0.21.0

### Patch Changes

- a5859c5: Resuming a persistent text conversation no longer asks the user to accept the terms again. The stored conversation was started behind the terms gate, so a resume treats them as accepted.

## 0.20.0

### Minor Changes

- bac5c96: Add the `persistent-session` attribute. Text conversations survive a dropped socket or a page reload: the widget stores the resume token per agent, keeps the transcript, reopens the chat on load, renders the history the server replays, and resumes when the sheet opens, the page returns to the foreground, or the next message is sent. The connection closes cleanly while the page is hidden. "End chat" forgets the conversation, and a workspace without persistent sessions falls back to a plain conversation.

## 0.19.1

## 0.19.0

## 0.18.3

## 0.18.2

## 0.18.1

## 0.18.0

## 0.17.1

## 0.17.0

### Minor Changes

- cc0c20c: Add a `show_language_selector_on_trigger` widget config option (and matching `show-language-selector-on-trigger` embed attribute). Default `true` keeps the language dropdown on the collapsed launcher. Set to `false` to hide it there; the expanded sheet header still shows it.

### Patch Changes

- d4313cc: Support concurrency wait-queue (`queue_status`) server events: show a waiting status while all agents are busy, hide the typing indicator and block text/attachment sending while queued, and render a friendly non-error message when the queue wait times out.

## 0.16.4

## 0.16.3

## 0.16.2

## 0.16.1

## 0.16.0

### Minor Changes

- 1cf281e: Add experimental self-hosted orchestrator support. Setting the `orchestrator-url` attribute (optionally with `orchestrator-agent-config` carrying the exported agent configuration JSON) connects the widget to a self-hosted orchestrator instead of the ElevenLabs cloud, with no HTTP config fetch. Like the client SDK's `orchestrator` session option, these attributes are experimental and may change without a major version bump.

## 0.15.1

## 0.15.0

### Minor Changes

- f7f6391: Add a `show_resize_button` widget config option (and matching
  `show-resize-button` embed attribute) that controls the expand/collapse resize
  button in the widget header. Defaults to `true`; set to `false` to hide it.

## 0.14.12

## 0.14.11

## 0.14.10

## 0.14.9

## 0.14.8

## 0.14.7

## 0.14.6

## 0.14.5

## 0.14.4

## 0.14.3

## 0.14.2

## 0.14.1

## 0.14.0

## 0.13.1

## 0.13.0

## 0.12.9

## 0.12.8

## 0.12.7

## 0.12.6

## 0.12.5

## 0.12.4

## 0.12.3

## 0.12.2

## 0.12.1

## 0.12.0

## 0.11.7

## 0.11.6

## 0.11.5

## 0.11.4

## 0.11.3

## 0.11.2

## 0.11.1

## 0.11.0

### Minor Changes

- e656158: Auto-select widget language from localStorage history and browser language preferences.

  When no explicit `language` attribute is set, the widget now resolves the initial language by checking (in order):
  1. The `language` attribute on the widget element
  2. The last language the user selected (persisted in localStorage)
  3. The user's browser language preferences (`navigator.languages`)
  4. The agent's default language

  Language selections are persisted to localStorage so returning users see their preferred language automatically.

## 0.10.6

## 0.10.5

## 0.10.4

## 0.10.3

## 0.10.2

## 0.10.1

## 0.10.1-next.0

## 0.10.0

## 0.9.1

### Patch Changes

- 6946723: Fix style does not show correctly in safari.

## 0.9.0

### Minor Changes

- 6846068: Ability to show agent tool usage status
- 6846068: New agent status badge for long tool call

### Patch Changes

- a71950d: strip emotion tag

## 0.8.2

## 0.0.0-beta.0

## 0.8.1

### Patch Changes

- c96feb1: Reset microphone mute state when call ends to prevent UI/audio desync on subsequent calls

## 0.8.0

### Minor Changes

- 75b01f2: Fix styling issue in shadow root

## 0.7.0

### Minor Changes

- 29ef161: Allow the widget to be dismissable via an optional parameter.
