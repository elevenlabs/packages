# @elevenlabs/react-native

## 1.4.8

### Patch Changes

- Updated dependencies [9a30763]
  - @elevenlabs/client@1.45.0
  - @elevenlabs/react@1.26.8

## 1.4.7

### Patch Changes

- Updated dependencies [39211dc]
- Updated dependencies [3a9635f]
- Updated dependencies [c12ab27]
  - @elevenlabs/client@1.44.1
  - @elevenlabs/react@1.26.7

## 1.4.6

### Patch Changes

- Updated dependencies [775387b]
  - @elevenlabs/client@1.44.0
  - @elevenlabs/react@1.26.6

## 1.4.5

### Patch Changes

- Updated dependencies [c431667]
- Updated dependencies [f94c8f0]
  - @elevenlabs/client@1.43.0
  - @elevenlabs/react@1.26.5

## 1.4.4

### Patch Changes

- Updated dependencies [94a7556]
  - @elevenlabs/client@1.42.1
  - @elevenlabs/react@1.26.4

## 1.4.3

### Patch Changes

- Updated dependencies [52056ca]
  - @elevenlabs/client@1.42.0
  - @elevenlabs/react@1.26.3

## 1.4.2

### Patch Changes

- Updated dependencies [e5eba4a]
  - @elevenlabs/client@1.41.0
  - @elevenlabs/react@1.26.2

## 1.4.1

### Patch Changes

- Updated dependencies [06c497e]
  - @elevenlabs/client@1.40.1
  - @elevenlabs/react@1.26.1

## 1.4.0

### Minor Changes

- ec8d760: Add `onAgentResponseMetadata({ metadata, event_id })`, called with the metadata the agent's LLM attached to a response, such as a custom LLM's response metadata. The server sends it only when `agent_response_metadata` is enabled in the agent's client events. The event is still passed to `onDebug` as before. `@elevenlabs/types` gains the `agent_response_metadata` event.

### Patch Changes

- 2fa9a95: Stop the native audio session when a voice session fails to start after the session was started, so a failed start leaves no active audio session behind.
- Updated dependencies [ec8d760]
  - @elevenlabs/client@1.40.0
  - @elevenlabs/react@1.26.0

## 1.3.3

### Patch Changes

- f18e042: The `environment` session option is now sent as `environment` on the `conversation_initiation_client_data` message, the field the agent's environment variables resolve against. It is still added to the WebSocket URL and the conversation-token URL as before.
- Updated dependencies [f18e042]
  - @elevenlabs/client@1.39.2
  - @elevenlabs/react@1.25.2

## 1.3.2

### Patch Changes

- Updated dependencies [384df64]
  - @elevenlabs/client@1.39.1
  - @elevenlabs/react@1.25.1

## 1.3.1

### Patch Changes

- Updated dependencies [b309f8e]
- Updated dependencies [a5fde30]
- Updated dependencies [f4655f1]
  - @elevenlabs/client@1.39.0
  - @elevenlabs/react@1.25.0

## 1.3.0

### Minor Changes

- 232f21c: Export `useConversationClientTool` from `@elevenlabs/react-native`, so a component can register a client tool while it is mounted and have it removed when it unmounts, as it can with `@elevenlabs/react`.

### Patch Changes

- 925691b: Fix conversation audio always playing through the phone speaker on Android, even with a Bluetooth or wired headset connected. Output now prefers a Bluetooth headset, then a wired headset, then the speaker, then the earpiece.
- 232f21c: A client tool call for a tool that isn't in `clientTools` is now always answered with an error `client_tool_result`, including when `onUnhandledClientToolCall` is set. Previously, setting that callback stopped the result from being sent, leaving the agent waiting on a tool call nothing would answer. `onUnhandledClientToolCall` is still called, and still replaces the `onError` report.
- Updated dependencies [bca0531]
- Updated dependencies [194bf33]
- Updated dependencies [232f21c]
- Updated dependencies [12bec81]
  - @elevenlabs/client@1.38.0
  - @elevenlabs/react@1.24.0

## 1.2.42

### Patch Changes

- Updated dependencies [9bbf514]
  - @elevenlabs/client@1.37.1
  - @elevenlabs/react@1.23.1

## 1.2.41

### Patch Changes

- Updated dependencies [d88d47f]
- Updated dependencies [179dc58]
- Updated dependencies [5c7e913]
- Updated dependencies [7eedbeb]
- Updated dependencies [e1a5a46]
- Updated dependencies [de331bc]
  - @elevenlabs/client@1.37.0
  - @elevenlabs/react@1.23.0

## 1.2.40

### Patch Changes

- a6bbdee: WebRTC sessions that end because the LiveKit connection failed now reach `onDisconnect` with `reason: "error"` instead of `reason: "agent"`. This covers rooms that close for a failure reason such as `SIGNAL_CLOSE`, `CONNECTION_TIMEOUT`, `MEDIA_FAILURE` or `AGENT_ERROR`, and the agent dropping out of the room while LiveKit is reconnecting. Rooms the server closes on purpose, and an agent that leaves a connected room, are still reported as `reason: "agent"`.
- Updated dependencies [a6bbdee]
  - @elevenlabs/client@1.36.1
  - @elevenlabs/react@1.22.1

## 1.2.39

### Patch Changes

- Updated dependencies [a2d3513]
- Updated dependencies [a2d3513]
  - @elevenlabs/client@1.36.0
  - @elevenlabs/react@1.22.0

## 1.2.38

### Patch Changes

- Updated dependencies [3d1c8ef]
  - @elevenlabs/client@1.35.0
  - @elevenlabs/react@1.21.1

## 1.2.37

### Patch Changes

- Updated dependencies [29f9b8e]
- Updated dependencies [6dab091]
  - @elevenlabs/client@1.34.0
  - @elevenlabs/react@1.21.0

## 1.2.36

### Patch Changes

- Updated dependencies [23e10c4]
- Updated dependencies [37bdc21]
  - @elevenlabs/client@1.33.0
  - @elevenlabs/react@1.20.3

## 1.2.35

### Patch Changes

- Updated dependencies [e92f62e]
  - @elevenlabs/client@1.32.1
  - @elevenlabs/react@1.20.2

## 1.2.34

### Patch Changes

- Updated dependencies [695dadc]
  - @elevenlabs/client@1.32.0
  - @elevenlabs/react@1.20.1

## 1.2.33

### Patch Changes

- Updated dependencies [8ed0b79]
- Updated dependencies [8ed0b79]
- Updated dependencies [93991e2]
  - @elevenlabs/client@1.31.0
  - @elevenlabs/react@1.20.0

## 1.2.32

### Patch Changes

- Updated dependencies [3855a41]
  - @elevenlabs/client@1.30.0
  - @elevenlabs/react@1.19.1

## 1.2.31

### Patch Changes

- Updated dependencies [dca95fb]
  - @elevenlabs/client@1.29.0
  - @elevenlabs/react@1.19.0

## 1.2.30

### Patch Changes

- Updated dependencies [bac5c96]
- Updated dependencies [bac5c96]
  - @elevenlabs/client@1.28.0
  - @elevenlabs/react@1.18.0

## 1.2.29

### Patch Changes

- Updated dependencies [7f316ec]
- Updated dependencies [050aeea]
  - @elevenlabs/client@1.27.0
  - @elevenlabs/react@1.17.0

## 1.2.28

### Patch Changes

- Updated dependencies [32358cc]
- Updated dependencies [e2d1ac7]
- Updated dependencies [33a5042]
- Updated dependencies [eaab81f]
  - @elevenlabs/client@1.26.0
  - @elevenlabs/react@1.16.0

## 1.2.27

### Patch Changes

- Updated dependencies [de2f863]
  - @elevenlabs/client@1.25.0
  - @elevenlabs/react@1.15.2

## 1.2.26

### Patch Changes

- Updated dependencies [afd2170]
- Updated dependencies [aad288c]
  - @elevenlabs/client@1.24.0
  - @elevenlabs/react@1.15.1

## 1.2.25

### Patch Changes

- Updated dependencies [f94ef6d]
  - @elevenlabs/client@1.23.0
  - @elevenlabs/react@1.15.0

## 1.2.24

### Patch Changes

- Updated dependencies [b60d460]
- Updated dependencies [be9cb0c]
- Updated dependencies [dce9815]
- Updated dependencies [ce34dbc]
- Updated dependencies [ce34dbc]
- Updated dependencies [79a9d4f]
  - @elevenlabs/client@1.22.0
  - @elevenlabs/react@1.14.0

## 1.2.23

### Patch Changes

- Updated dependencies [eea19d2]
- Updated dependencies [e3d1c40]
  - @elevenlabs/client@1.21.0
  - @elevenlabs/react@1.13.0

## 1.2.22

### Patch Changes

- Updated dependencies [d73eca4]
  - @elevenlabs/client@1.20.0
  - @elevenlabs/react@1.12.4

## 1.2.21

### Patch Changes

- Updated dependencies [a82a0c5]
- Updated dependencies [118fd04]
- Updated dependencies [f4c5588]
  - @elevenlabs/client@1.19.1
  - @elevenlabs/react@1.12.3

## 1.2.20

### Patch Changes

- Updated dependencies [880edd2]
- Updated dependencies [a068144]
  - @elevenlabs/client@1.19.0
  - @elevenlabs/react@1.12.2

## 1.2.19

### Patch Changes

- Updated dependencies [92e70c6]
- Updated dependencies [93cf08c]
- Updated dependencies [1a1f440]
- Updated dependencies [fb06e12]
  - @elevenlabs/client@1.18.0
  - @elevenlabs/react@1.12.1

## 1.2.18

### Patch Changes

- Updated dependencies [a96f220]
  - @elevenlabs/client@1.17.0
  - @elevenlabs/react@1.12.0

## 1.2.17

### Patch Changes

- Updated dependencies [139ed79]
  - @elevenlabs/client@1.16.0
  - @elevenlabs/react@1.11.0

## 1.2.16

### Patch Changes

- Updated dependencies [6b1f43d]
  - @elevenlabs/client@1.15.2
  - @elevenlabs/react@1.10.2

## 1.2.15

### Patch Changes

- Updated dependencies [df7f31a]
- Updated dependencies [bb001b1]
- Updated dependencies [d8892fd]
- Updated dependencies [0f12b01]
  - @elevenlabs/client@1.15.1
  - @elevenlabs/react@1.10.1

## 1.2.14

### Patch Changes

- Updated dependencies [f149d9d]
  - @elevenlabs/client@1.15.0
  - @elevenlabs/react@1.10.0

## 1.2.13

### Patch Changes

- @elevenlabs/client@1.14.1
- @elevenlabs/react@1.9.1

## 1.2.12

### Patch Changes

- Updated dependencies [2277139]
  - @elevenlabs/client@1.14.0
  - @elevenlabs/react@1.9.0

## 1.2.11

### Patch Changes

- Updated dependencies [44336a2]
  - @elevenlabs/client@1.13.0
  - @elevenlabs/react@1.8.0

## 1.2.10

### Patch Changes

- Updated dependencies [71bc3d5]
  - @elevenlabs/client@1.12.1
  - @elevenlabs/react@1.7.1

## 1.2.9

### Patch Changes

- Updated dependencies [c086dad]
- Updated dependencies [bce3fac]
  - @elevenlabs/client@1.12.0
  - @elevenlabs/react@1.7.0

## 1.2.8

### Patch Changes

- Updated dependencies [8b362c9]
  - @elevenlabs/client@1.11.2
  - @elevenlabs/react@1.6.8

## 1.2.7

### Patch Changes

- @elevenlabs/client@1.11.1
- @elevenlabs/react@1.6.7

## 1.2.6

### Patch Changes

- Updated dependencies [062d715]
  - @elevenlabs/client@1.11.0
  - @elevenlabs/react@1.6.6

## 1.2.5

### Patch Changes

- Updated dependencies [fdad576]
  - @elevenlabs/client@1.10.0
  - @elevenlabs/react@1.6.5

## 1.2.4

### Patch Changes

- Updated dependencies [d1cadcd]
  - @elevenlabs/client@1.9.0
  - @elevenlabs/react@1.6.4

## 1.2.3

### Patch Changes

- Updated dependencies [a9dcb56]
  - @elevenlabs/client@1.8.1
  - @elevenlabs/react@1.6.3

## 1.2.2

### Patch Changes

- 796ade1: Fix React Native SDK imports so native builds no longer pull in DOM/Web-only APIs from the client package.
- Updated dependencies [796ade1]
  - @elevenlabs/client@1.8.0
  - @elevenlabs/react@1.6.2

## 1.2.1

### Patch Changes

- Updated dependencies [ae50508]
  - @elevenlabs/client@1.7.1
  - @elevenlabs/react@1.6.1

## 1.2.0

### Minor Changes

- 1216ded: Add full tool result payload support to `onAgentToolResponse`.

  The `onAgentToolResponse` callback now also receives `agent_tool_response_full_payload` server events, delivering the raw `full_tool_result` string (capped at 64 KB) alongside the existing summary events. Consumers can distinguish between the two by checking for the presence of `full_tool_result` on the payload. To receive full payloads, enable the `agent_tool_response_full_payload` client event in the agent's configuration UI.

  ```tsx
  <ConversationProvider
    agentId="…"
    onAgentToolResponse={payload => {
      if ("full_tool_result" in payload) {
        if (payload.truncated) {
          console.warn("full payload truncated to 64 KB");
        }
        console.log(payload.tool_name, payload.full_tool_result);
      } else {
        console.log(payload.tool_call_id, payload.is_error);
      }
    }}
  >
    …
  </ConversationProvider>
  ```

  The same callback is available on `useConversation`, `startSession`, and the lower-level `Conversation.startSession` in `@elevenlabs/client`.

### Patch Changes

- Updated dependencies [1216ded]
  - @elevenlabs/client@1.7.0
  - @elevenlabs/react@1.6.0

## 1.1.6

### Patch Changes

- Updated dependencies [84ec003]
- Updated dependencies [3b40bda]
  - @elevenlabs/client@1.6.0
  - @elevenlabs/react@1.5.0

## 1.1.5

### Patch Changes

- Updated dependencies [8c6213f]
- Updated dependencies [1153428]
- Updated dependencies [33c38e4]
  - @elevenlabs/client@1.5.0
  - @elevenlabs/react@1.4.0

## 1.1.4

### Patch Changes

- Updated dependencies [a8c2d5d]
- Updated dependencies [a8c2d5d]
- Updated dependencies [3a9d14a]
  - @elevenlabs/client@1.4.0
  - @elevenlabs/react@1.3.0

## 1.1.3

### Patch Changes

- Updated dependencies [748cbe0]
  - @elevenlabs/client@1.3.1
  - @elevenlabs/react@1.2.1

## 1.1.2

### Patch Changes

- Updated dependencies [606d018]
  - @elevenlabs/client@1.3.0
  - @elevenlabs/react@1.2.0

## 1.1.1

### Patch Changes

- Updated dependencies [4237f72]
  - @elevenlabs/client@1.2.1
  - @elevenlabs/react@1.1.1

## 1.1.0

### Minor Changes

- 0d5c368: Fix getInputVolume/getOutputVolume returning 0 in React Native by adding native volume providers using LiveKit's RMS and multiband FFT processors.

  **Breaking:** `getByteFrequencyData()` now returns data focused on the human voice range (100-8000 Hz) instead of the full spectrum (0 to sampleRate/2). On web, `getVolume()` is also computed from this range. The deprecated `getAnalyser()` method still provides direct access to the raw `AnalyserNode` for consumers needing full-spectrum data.

### Patch Changes

- Updated dependencies [806edd0]
- Updated dependencies [0d5c368]
  - @elevenlabs/react@1.1.0
  - @elevenlabs/client@1.2.0

## 1.0.3

### Patch Changes

- 50ea6ef: fix: use explicit .js extensions in ESM imports for Node.js compatibility

  Switch `moduleResolution` from `bundler` to `nodenext` and add `.js` extensions to all relative imports. The published packages use `"type": "module"` but the compiled output had extensionless imports, which breaks Node.js ESM resolution. Also add `"type": "module"` to `@elevenlabs/types`.

- Updated dependencies [50ea6ef]
  - @elevenlabs/client@1.1.2
  - @elevenlabs/react@1.0.3

## 1.0.2

### Patch Changes

- Updated dependencies [f29c44b]
  - @elevenlabs/client@1.1.1
  - @elevenlabs/react@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [0b24a1a]
  - @elevenlabs/client@1.1.0
  - @elevenlabs/react@1.0.1

## 1.0.0

### Major Changes

- a72ca40: **Breaking:** Complete API rewrite. The custom LiveKit-based implementation (`ElevenLabsProvider`, `useConversation`) has been removed and replaced with re-exports from `@elevenlabs/react`.

  The package now provides `ConversationProvider` and granular hooks (`useConversationControls`, `useConversationStatus`, `useConversationInput`, `useConversationMode`, `useConversationFeedback`) instead of the previous monolithic `useConversation` hook.

  On React Native, the package performs side-effects on import: polyfilling WebRTC globals, configuring native AudioSession, and registering a platform-specific voice session strategy. On web, it re-exports without side-effects.

  ## Migration

  **Before:**

  ```tsx
  import {
    ElevenLabsProvider,
    useConversation,
  } from "@elevenlabs/react-native";

  function App() {
    return (
      <ElevenLabsProvider>
        <Conversation />
      </ElevenLabsProvider>
    );
  }

  function Conversation() {
    const conversation = useConversation({
      onConnect: ({ conversationId }) =>
        console.log("Connected", conversationId),
      onError: message => console.error(message),
    });

    return (
      <Button
        onPress={() => conversation.startSession({ agentId: "your-agent-id" })}
      />
    );
  }
  ```

  **After:**

  ```tsx
  import {
    ConversationProvider,
    useConversationControls,
    useConversationStatus,
  } from "@elevenlabs/react-native";

  function App() {
    return (
      <ConversationProvider
        onConnect={({ conversationId }) =>
          console.log("Connected", conversationId)
        }
        onError={message => console.error(message)}
      >
        <Conversation />
      </ConversationProvider>
    );
  }

  function Conversation() {
    const { startSession } = useConversationControls();
    const { status } = useConversationStatus();

    return (
      <Button onPress={() => startSession({ agentId: "your-agent-id" })} />
    );
  }
  ```

### Patch Changes

- a8883a1: Replace microbundle with rolldown for IIFE builds (client, react) and tsc-only builds (react-native). No public API changes — the CDN bundle format changes from UMD to IIFE.
- Updated dependencies [f174972]
- Updated dependencies [f174972]
- Updated dependencies [f174972]
- Updated dependencies [1dbda93]
- Updated dependencies [1dc66aa]
- Updated dependencies [f174972]
- Updated dependencies [1fd59f9]
- Updated dependencies [93a247e]
- Updated dependencies [f174972]
- Updated dependencies [a72ca40]
- Updated dependencies [93a247e]
- Updated dependencies [245ce5c]
- Updated dependencies [a8883a1]
- Updated dependencies [f174972]
  - @elevenlabs/client@1.0.0
  - @elevenlabs/react@1.0.0

## 0.6.0

### Minor Changes

- 1b84231: Add `guardrail_triggered` server-to-client WebSocket event, emitted when a guardrail is triggered during the conversation.

  **New callback:** `onGuardrailTriggered` on `Callbacks` — fires when the server detects a guardrail violation.

  ```js
  const conversation = await Conversation.startSession({
    agentId: "your-agent-id",
    onGuardrailTriggered: () => {
      console.log("A guardrail was triggered");
    },
  });
  ```

### Patch Changes

- Updated dependencies [1b84231]
  - @elevenlabs/types@0.7.0

## 1.0.0-rc.0

### Major Changes

- 77798c7: **Breaking:** Complete API rewrite. The custom LiveKit-based implementation (`ElevenLabsProvider`, `useConversation`) has been removed and replaced with re-exports from `@elevenlabs/react`.

  The package now provides `ConversationProvider` and granular hooks (`useConversationControls`, `useConversationStatus`, `useConversationInput`, `useConversationMode`, `useConversationFeedback`) instead of the previous monolithic `useConversation` hook.

  On React Native, the package performs side-effects on import: polyfilling WebRTC globals, configuring native AudioSession, and registering a platform-specific voice session strategy. On web, it re-exports without side-effects.

  ## Migration

  **Before:**

  ```tsx
  import {
    ElevenLabsProvider,
    useConversation,
  } from "@elevenlabs/react-native";

  function App() {
    return (
      <ElevenLabsProvider>
        <Conversation />
      </ElevenLabsProvider>
    );
  }

  function Conversation() {
    const conversation = useConversation({
      onConnect: ({ conversationId }) =>
        console.log("Connected", conversationId),
      onError: message => console.error(message),
    });

    return (
      <Button
        onPress={() => conversation.startSession({ agentId: "your-agent-id" })}
      />
    );
  }
  ```

  **After:**

  ```tsx
  import {
    ConversationProvider,
    useConversationControls,
    useConversationStatus,
  } from "@elevenlabs/react-native";

  function App() {
    return (
      <ConversationProvider
        onConnect={({ conversationId }) =>
          console.log("Connected", conversationId)
        }
        onError={message => console.error(message)}
      >
        <Conversation />
      </ConversationProvider>
    );
  }

  function Conversation() {
    const { startSession } = useConversationControls();
    const { status } = useConversationStatus();

    return (
      <Button onPress={() => startSession({ agentId: "your-agent-id" })} />
    );
  }
  ```

### Patch Changes

- ea66b5e: Replace microbundle with rolldown for IIFE builds (client, react) and tsc-only builds (react-native). No public API changes — the CDN bundle format changes from UMD to IIFE.
- Updated dependencies [81013c0]
- Updated dependencies [81013c0]
- Updated dependencies [81013c0]
- Updated dependencies [81013c0]
- Updated dependencies [cea40aa]
- Updated dependencies [81013c0]
- Updated dependencies [77798c7]
- Updated dependencies [cea40aa]
- Updated dependencies [cfea047]
- Updated dependencies [ea66b5e]
- Updated dependencies [81013c0]
  - @elevenlabs/client@1.0.0-rc.0
  - @elevenlabs/react@1.0.0-rc.0

## 0.5.12

### Patch Changes

- a85e24d: add multimodal_message WebSocket event
- Updated dependencies [a85e24d]
  - @elevenlabs/types@0.6.1

## 0.5.11

### Patch Changes

- Updated dependencies [3a2d602]
  - @elevenlabs/types@0.6.0

## 0.5.10

### Patch Changes

- 3a8cc56: Fix establishing text-only conversations. Note: This change also regresses a bug-fix where access to audio input is requested, even for text-only conversations.

## 0.5.9

### Patch Changes

- 9caf68f: Add missing top-level `textOnly` option and ensure normalization with the existing option passable via the overrides object: Providing one will propagate to the other, with the top-level taking precedence, in case of conflict.
- Updated dependencies [f364f50]
  - @elevenlabs/types@0.5.0

## 0.5.8

### Patch Changes

- e7ad363: Minor change to the README.
