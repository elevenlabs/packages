import { SessionConfig, AudioWorkletConfig } from "@elevenlabs/client";
import { ReadonlySignal, useComputed } from "@preact/signals";
import { ComponentChildren } from "preact";
import { createContext } from "preact/compat";
import { useAttribute } from "./attributes";
import { useLanguageConfig } from "./language-config";
import { useOrchestrator } from "./orchestrator-config";
import { useServerLocation } from "./server-location";

import { useContextSafely } from "../utils/useContextSafely";
import { parseBoolAttribute } from "../types/attributes";
import { useTextOnly, useWebRTC } from "./widget-config";
import { parseDynamicVariables } from "../utils/dynamicVariables";

const SessionConfigContext =
  createContext<ReadonlySignal<SessionConfig> | null>(null);

interface SessionConfigProviderProps {
  children: ComponentChildren;
}

export function SessionConfigProvider({
  children,
}: SessionConfigProviderProps) {
  const { language, languageOverride } = useLanguageConfig();
  const overridePrompt = useAttribute("override-prompt");
  const overrideLLM = useAttribute("override-llm");
  const overrideSpeed = useAttribute("override-speed");
  const overrideStability = useAttribute("override-stability");
  const overrideSimilarityBoost = useAttribute("override-similarity-boost");
  const overrideCloneStrength = useAttribute("override-clone-strength");
  const overrideGainDb = useAttribute("override-gain-db");
  const overrideFirstMessage = useAttribute("override-first-message");
  const overrideVoiceId = useAttribute("override-voice-id");
  const overrideTextOnly = useAttribute("override-text-only");
  const userId = useAttribute("user-id");
  const persistentSession = useAttribute("persistent-session");
  const overrides = useComputed<SessionConfig["overrides"]>(() => ({
    agent: {
      prompt: {
        prompt: overridePrompt.value,
        llm: overrideLLM.value,
      },
      firstMessage: overrideFirstMessage.value,
      language: language.value.languageCode,
    },
    tts: {
      voiceId: overrideVoiceId.value,
      speed: overrideSpeed.value ? parseFloat(overrideSpeed.value) : undefined,
      stability: overrideStability.value
        ? parseFloat(overrideStability.value)
        : undefined,
      similarityBoost: overrideSimilarityBoost.value
        ? parseFloat(overrideSimilarityBoost.value)
        : undefined,
      cloneStrength: overrideCloneStrength.value
        ? parseFloat(overrideCloneStrength.value)
        : undefined,
      gainDb: overrideGainDb.value
        ? parseFloat(overrideGainDb.value)
        : undefined,
    },
    conversation: {
      textOnly: parseBoolAttribute(overrideTextOnly.value) ?? undefined,
    },
  }));

  const dynamicVariablesJSON = useAttribute("dynamic-variables");
  const dynamicVariables = useComputed(() =>
    parseDynamicVariables(dynamicVariablesJSON.value)
  );

  const rawAudioProcessor = useAttribute("worklet-path-raw-audio-processor");
  const audioConcatProcessor = useAttribute(
    "worklet-path-audio-concat-processor"
  );
  const libsamplerate = useAttribute("worklet-path-libsamplerate");

  const { webSocketUrl } = useServerLocation();
  const agentId = useAttribute("agent-id");
  const signedUrl = useAttribute("signed-url");
  const orchestrator = useOrchestrator();
  const environment = useAttribute("environment");
  const textOnly = useTextOnly();
  const useWebRTCEnabled = useWebRTC();
  const value = useComputed<SessionConfig | null>(() => {
    const isWebRTC = useWebRTCEnabled.value;
    const baseConfig = {
      dynamicVariables: dynamicVariables.value,
      overrides: overrides.value,
      connectionDelay: { default: 300 },
      textOnly: textOnly.value,
      userId: userId.value || undefined,
      libsampleratePath: libsamplerate.value,
      workletPaths: {
        rawAudioProcessor: rawAudioProcessor.value,
        audioConcatProcessor: audioConcatProcessor.value,
      },
    } as const satisfies Partial<SessionConfig | AudioWorkletConfig>;

    if (orchestrator.enabled.value) {
      const orchestratorConfig = orchestrator.config.value;
      if (!orchestratorConfig) {
        return null;
      }

      // Self-hosted orchestrators only expose the conversation WebSocket
      return {
        orchestrator: orchestratorConfig,
        connectionType: "websocket" as const,
        ...baseConfig,
        overrides: {
          ...overrides.value,
          agent: {
            ...overrides.value?.agent,
            language: languageOverride.value,
          },
        },
      };
    }

    const cloudBaseConfig = {
      ...baseConfig,
      environment: environment.value || undefined,
      persistentSession:
        parseBoolAttribute(persistentSession.value) || undefined,
    };

    if (agentId.value) {
      if (isWebRTC) {
        return {
          agentId: agentId.value,
          origin: webSocketUrl.value,
          connectionType: "webrtc" as const,
          ...cloudBaseConfig,
        };
      } else {
        return {
          agentId: agentId.value,
          origin: webSocketUrl.value,
          connectionType: "websocket" as const,
          ...cloudBaseConfig,
        };
      }
    }

    if (signedUrl.value) {
      // signedUrl only supports websocket connections
      return {
        signedUrl: signedUrl.value,
        connectionType: "websocket" as const,
        ...cloudBaseConfig,
      };
    }

    console.error(
      "[ConversationalAI] Either agent-id, signed-url or orchestrator-url is required"
    );
    return null;
  });

  if (!value.value) {
    return null;
  }

  return (
    <SessionConfigContext.Provider
      value={value as ReadonlySignal<SessionConfig>}
    >
      {children}
    </SessionConfigContext.Provider>
  );
}

export function useSessionConfig() {
  return useContextSafely(SessionConfigContext);
}
