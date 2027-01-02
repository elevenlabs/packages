import {
  registerGlobals,
  AudioSession,
  AndroidAudioTypePresets,
} from "@livekit/react-native";
import type { Options } from "@elevenlabs/client";
import {
  setSetupStrategy,
  createConnection,
  setupWebRTCSession,
  type VoiceSessionSetupResult,
} from "@elevenlabs/client/internal";
import { attachNativeVolume } from "./nativeVolume.js";

// Polyfill WebRTC globals needed by livekit-client in React Native
registerGlobals();

async function connectAndPrepareSession(
  options: Options
): Promise<VoiceSessionSetupResult> {
  const connection = await createConnection(options);
  try {
    return attachNativeVolume(setupWebRTCSession(connection));
  } catch (error) {
    connection.close();
    throw error;
  }
}

/**
 * React Native voice session setup strategy.
 *
 * 1. Configures and starts the native AudioSession
 * 2. Creates a WebRTC connection and extracts its I/O controllers
 * 3. Wraps input/output controllers with native volume processors
 * 4. Wraps detach to stop the native AudioSession on cleanup
 *
 * Only WebRTC connections are supported on React Native.
 * WebSocket connections require Web Audio APIs (AudioContext,
 * AudioWorkletNode) that are not available in React Native.
 */
async function reactNativeSessionSetup(
  options: Options
): Promise<VoiceSessionSetupResult> {
  if (options.connectionType === "websocket" || options.signedUrl) {
    throw new Error(
      "WebSocket connections are not supported on React Native. " +
        "Only WebRTC connections are available. " +
        "Remove the connectionType/signedUrl option or use connectionType: 'webrtc'."
    );
  }

  await AudioSession.configureAudio({
    android: {
      // Always sent: the native module keeps the previous list across sessions
      preferredOutputList: ["bluetooth", "headset", "speaker", "earpiece"],
      audioTypeOptions: AndroidAudioTypePresets.communication,
    },
    ios: {
      defaultOutput: "speaker",
    },
  });
  await AudioSession.startAudioSession();

  try {
    const result = await connectAndPrepareSession(options);
    const originalDetach = result.detach;
    return {
      ...result,
      detach: async () => {
        try {
          await originalDetach();
        } finally {
          await AudioSession.stopAudioSession();
        }
      },
    };
  } catch (error) {
    await AudioSession.stopAudioSession().catch(() => {});
    throw error;
  }
}

setSetupStrategy(reactNativeSessionSetup);

export * from "./index.js";
