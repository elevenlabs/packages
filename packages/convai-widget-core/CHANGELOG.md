# @elevenlabs/convai-widget-core

## 0.35.0

### Minor Changes

- 9a30763: Add the `ca-residency` and `au-residency` server locations for the Canada and Australia data residency environments. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept them. Before this change the values fell back to `us`.

### Patch Changes

- Updated dependencies [9a30763]
  - @elevenlabs/client@1.45.0

## 0.34.1

### Patch Changes

- Updated dependencies [39211dc]
- Updated dependencies [3a9635f]
- Updated dependencies [c12ab27]
  - @elevenlabs/client@1.44.1

## 0.34.0

### Minor Changes

- 775387b: Add the `sg-residency` server location for the Singapore data residency environment. `serverLocation` in `@elevenlabs/react` and the widget's `server-location` attribute now accept it. Before this change the value fell back to `us`.

### Patch Changes

- 56523fb: The fullscreen mobile widget now holds still while typing on iOS: the page behind it stops scrolling, stays hidden around the keyboard, the input opens without the page jumping, the transcript stays on the latest message as the keyboard opens, and the "AI powered by" footer moves with the widget instead of overlapping the input.
- Updated dependencies [775387b]
  - @elevenlabs/client@1.44.0

## 0.33.2

### Patch Changes

- c431667: Add `splitAudioTags` to `@elevenlabs/client`, which splits agent text into plain text and audio tag parts. The widget now styles audio tags with it, so the client owns the one audio tag pattern used for both stripping and styling.
- Updated dependencies [c431667]
- Updated dependencies [f94c8f0]
  - @elevenlabs/client@1.43.0

## 0.33.1

### Patch Changes

- Updated dependencies [94a7556]
  - @elevenlabs/client@1.42.1

## 0.33.0

### Minor Changes

- 52056ca: When the agent allows it, a voice call resumed after a page navigation continues the same conversation. The offer to resume ends after two minutes and shows the end of the call. Adds a `resumeOnly` option to `persistentSession`.

### Patch Changes

- Updated dependencies [52056ca]
  - @elevenlabs/client@1.42.0

## 0.32.0

### Minor Changes

- e5eba4a: Add a `gainDb` TTS override to the client and an `override-gain-db` attribute to the widget.

### Patch Changes

- 40e16c5: Move the mic level bars from the header status pill to beside the mute button, next to the text box and in the collapsed launcher. They show only when mic muting is enabled, rest as dots, and hide while muted.
- 4f1e841: Keep the microphone muted when the user mutes it before the call finishes connecting.
- 40702e3: Keep audio tags out of a voice-capable agent's greeting when a persistent chat is restored after a reload or page change. The restored greeting showed tags such as `[happy]` that the widget had hidden before the reload.
- 676fc00: With the side panel layout, a conversation resumed after a navigation or reload now waits in the launcher instead of reopening the panel over the new page.
- 56d9e0f: Show an X instead of a minus on the side panel's close button.
- 7fcf0e3: Strip and style audio tags written in any language, such as `[차분]` or `[ríe]`, and stop leaving a space before punctuation where a tag was stripped. The widget now uses the `stripAudioTags` helper from `@elevenlabs/client`.
- Updated dependencies [e5eba4a]
  - @elevenlabs/client@1.41.0

## 0.31.2

### Patch Changes

- e716ced: Change the widget footer from "Powered by ElevenAgents" to "AI powered by ElevenAgents" to disclose that users are talking to an AI.
- 818c7a7: Explain every conversation failure in plain language instead of showing the raw technical reason, which is still logged to the console.
  - A conversation stopped by a guardrail shows "The agent can't help with this topic. Start a new conversation to continue."
  - A connection that cannot be made or is lost, and a call that reaches its time limit, each have their own message.
  - A persistent chat stopped by a guardrail or the time limit now ends with its message instead of pausing without one.
  - Any other failure shows "An error occurred. Please try again in a moment." A reason the server words for the visitor, such as a daily limit, is still shown.
  - A failed file upload no longer shows the browser's error text.
  - A call that times out in the wait queue no longer brings the greeting and its buttons back above the "all agents are busy" message.

  Adds the text contents keys `guardrail_triggered_title`, `connection_failed_title`, `connection_lost_title` and `time_limit_reached_title`, each with a matching `_description`, and `error_occurred_description`.

- f0b3c1e: Reset the Text/Voice mode toggle to voice when a conversation ends, so a new call no longer shows text mode.
- Updated dependencies [06c497e]
  - @elevenlabs/client@1.40.1

## 0.31.1

### Patch Changes

- Updated dependencies [ec8d760]
  - @elevenlabs/client@1.40.0

## 0.31.0

### Minor Changes

- 771309e: Add `launcher_accent`, `launcher_accent_hover`, `launcher_accent_active` and `launcher_accent_primary` styles so the launcher's call button can be colored apart from the sheet. They fall back to the accent colors.

### Patch Changes

- 7437ad0: Explain microphone problems in plain language when a call cannot start. A blocked, missing or busy microphone now shows what went wrong and how to fix it instead of the browser's raw reason (such as "Permission denied"), using six new text contents keys (`microphone_blocked_title`, `microphone_blocked_description`, and the same pair for `microphone_not_found` and `microphone_unavailable`). Error messages in the transcript are no longer red.
- b3b6ee5: Resuming an interrupted call from a minimized launcher now opens the widget, and the tiny launcher labels the resume button so it doesn't look like a new call. The default resume label is now "Resume call" instead of "Resume talking?".
- 69278d2: Show live mic level bars in the status pill during a voice call. While the microphone is muted, show a mic-off icon and a "Mic muted" status instead of "Listening".
- Updated dependencies [f18e042]
  - @elevenlabs/client@1.39.2

## 0.30.0

### Minor Changes

- e22360f: Add a `start-collapsed` option (`start_collapsed` in the widget config): `never` (default), `mobile` for screens under 768px wide, or `always`. The launcher starts as just the agent's logo. Tapping the logo opens the full launcher, or the chat directly when chat is the only choice, and closing that chat goes back to the logo. The collapsed logo of a `dismissible` widget also opens the chat directly when chat is the only choice.

### Patch Changes

- Updated dependencies [384df64]
  - @elevenlabs/client@1.39.1

## 0.29.1

### Patch Changes

- 25f5f0c: Stop iOS Safari from zooming in when the message or feedback input is focused, and keep the fullscreen mobile sheet on screen while the keyboard is open.
- f40f989: Scroll the transcript to the latest message when a call resumes after a page reload. It used to stay scrolled to the top.
- b293341: Keep the chat minimized after a page reload when the visitor minimized it, and on mobile, don't reopen a chat or call in progress fullscreen over the page. An interrupted call is offered back from the launcher instead.

## 0.29.0

### Minor Changes

- a1dff4d: Add `launcher_base`, `launcher_base_hover`, `launcher_base_active`, `launcher_base_border`, `launcher_base_subtle`, and `launcher_base_primary` styles to color the widget launcher separately from the sheet. Each falls back to its `base` counterpart, so existing widgets look the same.

### Patch Changes

- 95e7e39: Stop the launcher orb from flickering when the sheet closes.
- Updated dependencies [b309f8e]
- Updated dependencies [a5fde30]
- Updated dependencies [f4655f1]
  - @elevenlabs/client@1.39.0

## 0.28.1

### Patch Changes

- b734909: Keep "Powered by ElevenAgents" clear of the message input in the side panel and page layouts when `overlay_padding` is larger than the default.
- b734909: Show a minus instead of an X on the minimize button of the side panel and the mobile full-screen sheet, so it no longer reads as ending the conversation.

## 0.28.0

### Minor Changes

- 7f72021: Add a side panel layout. `layout="side-panel"` opens the chat as a full-height panel that slides in on the placement's side.
- 365224e: Make the minimize, launcher and resize button labels translatable through `text_contents` with the new `dismiss`, `open_chat`, `expand_widget` and `collapse_widget` keys.

### Patch Changes

- 7f72021: Restore the chat window's scale animation when it opens and closes, which had stopped running after the Tailwind v4 upgrade.
- Updated dependencies [bca0531]
- Updated dependencies [194bf33]
- Updated dependencies [232f21c]
- Updated dependencies [12bec81]
  - @elevenlabs/client@1.38.0

## 0.27.1

### Patch Changes

- bbdc7e3: Make the end-call button easier to find by tinting it with the `base_error` color. In the sheet it shows its "End" label, and the mute button moves to the left of the button row.
- Updated dependencies [9bbf514]
  - @elevenlabs/client@1.37.1

## 0.27.0

### Minor Changes

- 80ed76e: Add an `expand-on-carousel` setting (off by default). When it's on, the compact sheet on desktop expands when product cards arrive, unless the user has already resized it or the resize button is hidden. Cards in the compact sheet are now 240px wide.

### Patch Changes

- ff974be: Update `@preact/signals` to 2.11.4, the minimum version that works with Preact 11.1.
- Updated dependencies [d88d47f]
- Updated dependencies [5c7e913]
- Updated dependencies [7eedbeb]
- Updated dependencies [e1a5a46]
- Updated dependencies [de331bc]
  - @elevenlabs/client@1.37.0

## 0.26.0

### Minor Changes

- 1cf635d: Add a `layout="page"` attribute that makes the widget fill its host element as a full page that always shows the chat, with a call pane beside it on desktop.

### Patch Changes

- 3971c0f: Fix the widget staying hidden when always expanded is turned on after it has loaded.
- Updated dependencies [a6bbdee]
  - @elevenlabs/client@1.36.1

## 0.25.2

### Patch Changes

- fd3c20d: Keep the typing dots up after a tool call until the agent's reply shows, including when the agent spoke before calling the tool. System tools like `end_call` don't bring them back.
- 953b617: Lay out right-to-left replies correctly: markdown lists, blockquotes and table headers now start on the right in Arabic and other RTL text, and the message and feedback inputs follow the direction of the text typed into them.
- Updated dependencies [a2d3513]
- Updated dependencies [a2d3513]
  - @elevenlabs/client@1.36.0

## 0.25.1

### Patch Changes

- b3bf0e4: Show up to 10 cards in a carousel, up from 5.

## 0.25.0

### Minor Changes

- 5dc3299: Redesign the voice/text mode toggle as a Voice/Text segmented control, labeled in the expanded widget and icon-only in the compact widget, and add `voice_mode_label` and `text_mode_label` text contents for its labels.
- 3c69b6f: Add a `default-size` attribute (`compact` or `expanded`) that sets the size the widget's chat opens at.
- 131ddb9: Show a "new messages" button with a count when messages, like product carousels, arrive while the transcript is scrolled up. The labels can be customized with the `new_message` and `new_messages` text content keys, where `{count}` is replaced with the number of messages.

### Patch Changes

- 81afd10: Keep the transcript scrolling to new messages, like product carousels, after a scroll or swipe that didn't move it.
- Updated dependencies [3d1c8ef]
  - @elevenlabs/client@1.35.0

## 0.24.1

### Patch Changes

- Updated dependencies [29f9b8e]
- Updated dependencies [6dab091]
  - @elevenlabs/client@1.34.0

## 0.24.0

### Minor Changes

- a141a02: With `persistent-session` enabled, a voice call can be resumed after a page navigation: the next page shows the conversation so far with "Resume talking?". Resuming starts a new conversation that continues from those turns, and skips the greeting if the agent allows first message overrides.

## 0.23.0

### Minor Changes

- 23e10c4: Add a `cloneStrength` TTS override to the client and an `override-clone-strength` attribute to the widget.

### Patch Changes

- 4b2b8e5: Replay the rich content an agent showed when a persistent text conversation resumes. History rows can now carry `rich_content`.
- Updated dependencies [23e10c4]
  - @elevenlabs/client@1.33.0

## 0.22.2

### Patch Changes

- 507b082: Carousel card images use a 4:5 ratio again so tall products aren't cropped, and cards are 288px wide (240px on touch screens).

## 0.22.1

### Patch Changes

- Updated dependencies [e92f62e]
  - @elevenlabs/client@1.32.1

## 0.22.0

### Minor Changes

- e86b63c: Add a `transcript-speech-sync` attribute. Set it to `false` to show the agent's full message at once in voice calls instead of revealing it as the agent speaks.

### Patch Changes

- 2bbd8c2: Make carousel cards smaller on desktop, with square images like on touch screens, and add an optional star rating to each card. Cards accept a `rating` from 0 to 5 and an optional `review_count`, shown under the subtitle, for example ★★★★★ 4.7 (1,284).

## 0.21.6

### Patch Changes

- 1893782: Fix the carousel's previous/next arrow icons flickering while the transcript updates.
- ffab3e9: Show the text of a partially revealed markdown link instead of `[blocked]` until its URL is complete.
- fc0965b: Show typing dots in voice calls when the agent takes more than a second to start replying, or "Thinking..." under the avatar when the transcript is off. They stay on while a tool runs and stop after 10 seconds without a reply.
- Updated dependencies [695dadc]
  - @elevenlabs/client@1.32.0

## 0.21.5

### Patch Changes

- Updated dependencies [8ed0b79]
- Updated dependencies [93991e2]
  - @elevenlabs/client@1.31.0

## 0.21.4

### Patch Changes

- c48270b: Carousels show one dot per card and center the card you move to. On touch screens they scroll freely, with smaller cards and no arrows.
- 8c91bbb: On screens narrower than 768px, the chat now always opens fullscreen, and the header's resize button is replaced by a close button. Add `mobile-fullscreen="false"` to the embed to keep the previous behavior, where the chat opens compact and the resize button switches to fullscreen. Widgets with `always-expanded` also keep the previous behavior, since they can't be closed.

## 0.21.3

### Patch Changes

- e657aea: Show animated typing dots in text chat while the agent works on its reply. They go away when the reply starts, or when a tool call's "Working..." status shows. Screen readers announce the `typing_indicator` text.
- 2552ea9: Show a page indicator under rich-content carousels so users can tell there are more cards to scroll through, and add previous/next arrows.
- b8aff54: Show carousels in voice calls while the agent is still speaking, instead of waiting for the text before them to be said. Buttons still wait.

## 0.21.2

### Patch Changes

- Updated dependencies [3855a41]
  - @elevenlabs/client@1.30.0

## 0.21.1

### Patch Changes

- 279f134: Keep carousel card buttons clickable after the conversation moves on, so users can return to a product shown earlier.

## 0.21.0

### Minor Changes

- a7409ef: Reveal voice call transcripts in step with the agent's speech, using the audio's character alignment. If the agent is interrupted, only what was said is kept. Agents that don't send alignment show messages in full, as before.

### Patch Changes

- a5859c5: Resuming a persistent text conversation no longer asks the user to accept the terms again. The stored conversation was started behind the terms gate, so a resume treats them as accepted.
- Updated dependencies [dca95fb]
  - @elevenlabs/client@1.29.0

## 0.20.0

### Minor Changes

- bac5c96: Add the `persistent-session` attribute. Text conversations survive a dropped socket or a page reload: the widget stores the resume token per agent, keeps the transcript, reopens the chat on load, renders the history the server replays, and resumes when the sheet opens, the page returns to the foreground, or the next message is sent. The connection closes cleanly while the page is hidden. "End chat" forgets the conversation, and a workspace without persistent sessions falls back to a plain conversation.

### Patch Changes

- Updated dependencies [bac5c96]
  - @elevenlabs/client@1.28.0

## 0.19.1

### Patch Changes

- de709b7: Show first message quick replies below the first message in voice calls, and tighten rich content spacing and button padding.

## 0.19.0

### Minor Changes

- fbd1d64: Add an optional confirmation dialog before ending a chat or call, enabled with the `end-confirmation` attribute or `end_confirmation_enabled` config. Its text is customizable via text contents.
- d31b44a: Add carousel rich content to the widget, with scrollable item cards that can include an image, subtitle, description, and actions. Carousels remain in the transcript after a reply while their actions are removed.
- c43e787: Show rich content in voice calls when the transcript is visible.

### Patch Changes

- Updated dependencies [7f316ec]
- Updated dependencies [050aeea]
  - @elevenlabs/client@1.27.0

## 0.18.3

### Patch Changes

- 32358cc: Render `attachments` from agent messages in the widget transcript. Files with an https url show as an inline image when their mime type is an image, and as a download link otherwise. Attachment-only replies, which arrive with no text, now render instead of being dropped.
- e2d1ac7: Expose stable response IDs for agent messages and use them to prevent a reply
  from rendering twice when it is resent during a turn, while retaining
  compatibility with older orchestrators.
- a1a183d: Replace the crossed-out phone icon with a stop button and End chat tooltip for text-only conversations, align attachments on the left, and keep conversation controls right-aligned.
- Updated dependencies [32358cc]
- Updated dependencies [e2d1ac7]
- Updated dependencies [33a5042]
  - @elevenlabs/client@1.26.0

## 0.18.2

### Patch Changes

- 9618be8: Fix the reply after a tool call (including tool calls made by procedures) rendering twice by matching a canonical agent response to the stream segment it belongs to instead of the arrival order of segments in the turn.
- c7c5bdc: Keep markdown formatting in streamed agent replies and ignore streamed chat
  parts in voice conversations. The backend strips `*` and `##+` out of
  `agent_response` but not out of `agent_chat_response_part`, so a formatted reply
  no longer loses its emphasis and headings when the final response arrives.

## 0.18.1

### Patch Changes

- Updated dependencies [de2f863]
  - @elevenlabs/client@1.25.0

## 0.18.0

### Minor Changes

- 51c5e99: Greeting buttons now follow the active language, and update when the visitor switches language before a conversation starts.

### Patch Changes

- 55062f3: Fix the agent's first reply being dropped from the transcript in text chat when the agent has a first message configured.
- cda2efc: Prevent late agent responses around tool calls from rendering twice or disappearing from the transcript.
- Updated dependencies [afd2170]
- Updated dependencies [aad288c]
  - @elevenlabs/client@1.24.0

## 0.17.1

### Patch Changes

- Updated dependencies [f94ef6d]
  - @elevenlabs/client@1.23.0

## 0.17.0

### Minor Changes

- b60d460: Draw rich content alongside the first message, and echo button taps back to the
  server.

  A `first_message_rich_content` entry on the widget config is painted with the
  first message before any connection exists, so a text-only widget shows its
  buttons on a cold start. Tapping one starts the conversation with that button's
  message, the same way typing into the input does — previously a button was
  disabled until connected, which left a first-message button waiting for the
  session it would itself begin.

  A row the customer has already answered is retired rather than left sitting in
  the transcript. Whether a component does this is per-component, so display
  components can later stay and merely de-emphasise instead of disappearing.

  `sendUserMessage` accepts an optional attribution (`richContentId`) that rides
  the `user_message` event as `rich_content_id`; the widget sends it automatically
  when a button is tapped, on both the mid-conversation and conversation-starting
  paths. It names the row the button belonged to rather than the button itself —
  given the row, the message text says which button was pressed. Purely additive:
  servers that predate the field ignore it, and the message text alone remains
  what the agent acts on.

- d4313cc: Support concurrency wait-queue (`queue_status`) server events: show a waiting status while all agents are busy, hide the typing indicator and block text/attachment sending while queued, and render a friendly non-error message when the queue wait times out.
- be9cb0c: Add support for the `external_agent_disconnected` client event. The client SDK exposes a new `onExternalAgentDisconnected` callback, and the widget leaves external-agent mode (and clears the typing indicator) when the external human agent disconnects and the AI agent resumes control.
- cc0c20c: Add a `show_language_selector_on_trigger` widget config option (and matching `show-language-selector-on-trigger` embed attribute). Default `true` keeps the language dropdown on the collapsed launcher. Set to `false` to hide it there; the expanded sheet header still shows it.

### Patch Changes

- ba87df2: Show the agent's first message in text mode for agents that support both text and
  voice, not just text-only ones. Text mode drops the server-sent first message —
  it belongs to a turn the user's opening message immediately interrupts — and the
  local re-render that compensates was gated to text-only widgets, so Text & Voice
  agents showed no welcome message at all, including via `override-first-message`,
  which feeds the same suppressed path. It now renders for any agent that supports
  text mode with the text input enabled, as a preview before connecting and through
  a text conversation; voice conversations still use the server-sent copy, so there
  is never a duplicate. Because a voice-capable agent writes `first_message` for
  TTS, the local copy honours `strip_audio_tags` the way voice bubbles do, so tags
  like `[happy]` don't leak into the text bubble.

  First-message rich content follows the same rule, so a greeting that offers
  buttons no longer renders without them before the conversation starts.

  Side effect: the open-but-disconnected sheet now has a non-empty transcript, so
  the orb shrinks to the corner avatar, the call button moves from the orb into the
  action row, and the resize button appears — the same layout previously reached on
  the user's first message.

- Updated dependencies [b60d460]
- Updated dependencies [be9cb0c]
- Updated dependencies [dce9815]
- Updated dependencies [ce34dbc]
- Updated dependencies [ce34dbc]
- Updated dependencies [79a9d4f]
  - @elevenlabs/client@1.22.0

## 0.16.4

### Patch Changes

- Updated dependencies [eea19d2]
- Updated dependencies [e3d1c40]
  - @elevenlabs/client@1.21.0

## 0.16.3

### Patch Changes

- Updated dependencies [d73eca4]
  - @elevenlabs/client@1.20.0

## 0.16.2

### Patch Changes

- Updated dependencies [a82a0c5]
- Updated dependencies [118fd04]
- Updated dependencies [f4c5588]
  - @elevenlabs/client@1.19.1

## 0.16.1

### Patch Changes

- Updated dependencies [880edd2]
- Updated dependencies [a068144]
  - @elevenlabs/client@1.19.0

## 0.16.0

### Minor Changes

- 1cf281e: Add experimental self-hosted orchestrator support. Setting the `orchestrator-url` attribute (optionally with `orchestrator-agent-config` carrying the exported agent configuration JSON) connects the widget to a self-hosted orchestrator instead of the ElevenLabs cloud, with no HTTP config fetch. Like the client SDK's `orchestrator` session option, these attributes are experimental and may change without a major version bump.
- c7afdba: Render rich content components the agent sends, inline in the transcript,
  starting with quick reply buttons. A message button sends its text as the
  user's own turn; a link button opens its url in a new tab.

  Properties are validated before rendering, so a malformed or unrecognised
  component shows a short notice instead of breaking the transcript, and a
  component stays where it arrived with no message moved across it.

  Validation is built on `zod/mini`, which adds roughly 5 KB gzipped.

### Patch Changes

- 78cc4c1: Fix markdown not rendering in voice transcripts. Voice agent messages regressed to plain text in 0.12.6, so `**bold**`, lists, tables and links showed as literal markdown syntax while text chat rendered them correctly. Voice messages now go through the same markdown renderer as text, with emotion/audio tags styled by a rehype plugin that runs after sanitization (and skips code blocks).
- 97c9571: Fix the language dropdown being positioned away from its trigger when the widget is embedded inside a CSS container-query element (`container-type: inline-size`). Floating UI treats such an ancestor as a containing block for `position: fixed` descendants while browsers do not, so the dropdown was offset by the ancestor's position on the page. The widget's overlay root now establishes a containing block of its own, making the dropdown position independent of the host page's ancestor styles.
- Updated dependencies [92e70c6]
- Updated dependencies [93cf08c]
- Updated dependencies [1a1f440]
- Updated dependencies [fb06e12]
  - @elevenlabs/client@1.18.0

## 0.15.1

### Patch Changes

- Updated dependencies [a96f220]
  - @elevenlabs/client@1.17.0

## 0.15.0

### Minor Changes

- f7f6391: Add a `show_resize_button` widget config option (and matching
  `show-resize-button` embed attribute) that controls the expand/collapse resize
  button in the widget header. Defaults to `true`; set to `false` to hide it.

### Patch Changes

- Updated dependencies [139ed79]
  - @elevenlabs/client@1.16.0

## 0.14.12

### Patch Changes

- Updated dependencies [6b1f43d]
  - @elevenlabs/client@1.15.2

## 0.14.11

### Patch Changes

- Updated dependencies [df7f31a]
- Updated dependencies [bb001b1]
- Updated dependencies [d8892fd]
- Updated dependencies [0f12b01]
  - @elevenlabs/client@1.15.1

## 0.14.10

### Patch Changes

- Updated dependencies [f149d9d]
  - @elevenlabs/client@1.15.0

## 0.14.9

### Patch Changes

- 0a53f6c: Render markdown for text-only agent responses that arrive without streaming parts.
- 62e0992: Fix transcript rendering for turns that interleave text and tool calls: keep text segments split by a tool call as separate bubbles, and show the tool status badge only once per turn
  - @elevenlabs/client@1.14.1

## 0.14.8

### Patch Changes

- 009d28f: Re-enable agent_chat_response_part streaming in voice sessions

## 0.14.7

### Patch Changes

- Updated dependencies [2277139]
  - @elevenlabs/client@1.14.0

## 0.14.6

### Patch Changes

- Updated dependencies [44336a2]
  - @elevenlabs/client@1.13.0

## 0.14.5

### Patch Changes

- Updated dependencies [71bc3d5]
  - @elevenlabs/client@1.12.1

## 0.14.4

### Patch Changes

- Updated dependencies [c086dad]
- Updated dependencies [bce3fac]
  - @elevenlabs/client@1.12.0

## 0.14.3

### Patch Changes

- Updated dependencies [8b362c9]
  - @elevenlabs/client@1.11.2

## 0.14.2

### Patch Changes

- @elevenlabs/client@1.11.1

## 0.14.1

### Patch Changes

- Updated dependencies [062d715]
  - @elevenlabs/client@1.11.0

## 0.14.0

### Minor Changes

- fdad576: Add support for external_agent_joined and agent_typing events.

  These events are send when an external agent takes over from the ai agent,
  and when an agent is currently typing, respectively.

  Show an "Agent is typing ..." indicator when the external agent is typing.

### Patch Changes

- Updated dependencies [fdad576]
  - @elevenlabs/client@1.10.0

## 0.13.1

### Patch Changes

- 75f6be3: Fix compact and full trigger control alignment.

## 0.13.0

### Minor Changes

- 6458543: Add call and message entry points to the widget launcher.
  - Multimodal agents show both; voice-only shows call; text-only shows message.
  - Call connects directly on click; message opens the chat focused on the input.
  - The message entry point uses the existing `start_chat` text key.

## 0.12.9

### Patch Changes

- Updated dependencies [d1cadcd]
  - @elevenlabs/client@1.9.0

## 0.12.8

### Patch Changes

- 0f7e2e5: Style emotion/audio tags in voice transcripts when `strip_audio_tags` is off. Voice agent messages render plain text with tag pills instead of markdown; text chat still uses markdown.
- cf75e07: Treat null top-level `terms_html`/`terms_text` as a kill switch for the T&C modal. Previously, agents with the dashboard "Enable terms & conditions" toggle off but stale per-language preset terms would still show the modal because the widget always preferred `language_presets[lang].terms_html`. Per-language presets are now only consulted as overrides when the feature is enabled at top level.

## 0.12.7

### Patch Changes

- Updated dependencies [a9dcb56]
  - @elevenlabs/client@1.8.1

## 0.12.6

### Patch Changes

- Updated dependencies [796ade1]
  - @elevenlabs/client@1.8.0

## 0.12.5

### Patch Changes

- Updated dependencies [ae50508]
  - @elevenlabs/client@1.7.1

## 0.12.4

### Patch Changes

- 2cb042f: Fix voice widget transcripts so streamed agent response parts are ignored for voice sessions and late user transcripts are inserted before their matching agent response.

## 0.12.3

### Patch Changes

- 0b36f6b: Break ties on shared `eventId` with user-before-agent in transcript ordering. Fixes voice/DTMF turns where the agent message could render before the user transcript when both events of the turn carry the same `event_id`.

## 0.12.2

### Patch Changes

- Updated dependencies [1216ded]
  - @elevenlabs/client@1.7.0

## 0.12.1

### Patch Changes

- 6f13d2f: Fix text input submission for IME users by ignoring Enter keydowns while composition is active.
- Updated dependencies [84ec003]
- Updated dependencies [3b40bda]
  - @elevenlabs/client@1.6.0

## 0.12.0

### Minor Changes

- 8fe2d6a: Add file upload support to the embedded ConvAI widget

### Patch Changes

- Updated dependencies [8c6213f]
- Updated dependencies [1153428]
  - @elevenlabs/client@1.5.0

## 0.11.7

### Patch Changes

- Updated dependencies [a8c2d5d]
- Updated dependencies [a8c2d5d]
- Updated dependencies [3a9d14a]
  - @elevenlabs/client@1.4.0

## 0.11.6

### Patch Changes

- Updated dependencies [748cbe0]
  - @elevenlabs/client@1.3.1

## 0.11.5

### Patch Changes

- Updated dependencies [606d018]
  - @elevenlabs/client@1.3.0

## 0.11.4

### Patch Changes

- Updated dependencies [4237f72]
  - @elevenlabs/client@1.2.1

## 0.11.3

### Patch Changes

- 4bc8747: Fix transcript message ordering in voice mode where agent responses could appear before user messages.
- Updated dependencies [0d5c368]
  - @elevenlabs/client@1.2.0

## 0.11.2

### Patch Changes

- Updated dependencies [50ea6ef]
  - @elevenlabs/client@1.1.2

## 0.11.1

### Patch Changes

- Updated dependencies [f29c44b]
  - @elevenlabs/client@1.1.1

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

### Patch Changes

- Updated dependencies [1b84231]
- Updated dependencies [2e37cd9]
  - @elevenlabs/client@0.16.0

## 0.10.5

### Patch Changes

- Updated dependencies [a85e24d]
  - @elevenlabs/client@0.15.2

## 0.10.4

### Patch Changes

- 424225c: Fix audio tag stripping to only apply to voice transcripts, not text chat responses
- 17cf538: Update the widget's branding

## 0.10.3

### Patch Changes

- Updated dependencies [7368ccd]
  - @elevenlabs/client@0.15.1

## 0.10.2

### Patch Changes

- e454b9a: Register livekit-client pnpm patch in patchedDependencies (missing from PR #556 cherry-pick)

## 0.10.1

### Patch Changes

- 29e1dfc: Fix widget crash on Wix sites where addEventListener is made non-writable by Wix security hardening

## 0.10.1-next.0

### Patch Changes

- f15891e: Fix widget crash on Wix sites caused by frozen RTCPeerConnection prototype

## 0.10.0

### Minor Changes

- 3a2d602: Propagate event_id through transcript and streaming callbacks. Refactor tool status from Map-based tracking to inline transcript entries with display-transcript utility.
- 70257ce: Add `show-conversation-id` config option to control visibility of conversation ID in disconnection messages. Defaults to `true`. Error messages always show the conversation ID regardless of this setting.

### Patch Changes

- Updated dependencies [3a2d602]
  - @elevenlabs/client@0.15.0

## 0.9.1

### Patch Changes

- 6946723: Fix style does not show correctly in safari.

## 0.9.0

### Minor Changes

- 6846068: Ability to show agent tool usage status
- 6846068: New agent status badge for long tool call

### Patch Changes

- a71950d: strip emotion tag
- 8b75875: Fix rating and feedback submission so it supports widget embedding using only a signed-url attribute

## 0.8.2

### Patch Changes

- Updated dependencies [23ed493]
- Updated dependencies [5a9d468]
  - @elevenlabs/client@0.14.0

## 0.0.0-beta.0

### Patch Changes

- Updated dependencies [b559f42]
  - @elevenlabs/client@0.14.0-beta.0

## 0.8.1

### Patch Changes

- c96feb1: Reset microphone mute state when call ends to prevent UI/audio desync on subsequent calls

## 0.8.0

### Minor Changes

- 75b01f2: Fix styling issue in shadow root

## 0.7.0

### Minor Changes

- 44525f6: Bump tailwind to v4
- 29ef161: Allow the widget to be dismissable via an optional parameter.

### Patch Changes

- Updated dependencies [73cbdae]
  - @elevenlabs/client@0.13.1
