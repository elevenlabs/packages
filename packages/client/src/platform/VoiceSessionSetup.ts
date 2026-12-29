import type { Options } from "../BaseConversation.js";
import type { BaseConnection } from "../utils/BaseConnection.js";
import type { InputController } from "../InputController.js";
import type { OutputController } from "../OutputController.js";
import type { PlaybackEventTarget } from "../OutputController.js";
import { ModeEmitter, type ModeEventTarget } from "../ModeEventTarget.js";
import { WebRTCConnection } from "../utils/WebRTCConnection.js";
import { missingRegistrationError } from "./diagnostics.js";

export type VoiceSessionSetupResult = {
  connection: BaseConnection;
  input: InputController;
  output: OutputController;
  playbackEventTarget: PlaybackEventTarget | null;
  modeEventTarget: ModeEventTarget;
  detach: () => Promise<void>;
};

export type VoiceSessionSetupStrategy = (
  options: Options
) => Promise<VoiceSessionSetupResult>;

/**
 * The active session setup strategy.
 * Defaults to undefined — set by platform-specific entrypoints on import.
 */
export let setupStrategy: VoiceSessionSetupStrategy | undefined;

/**
 * Override the voice session setup strategy.
 * Called by platform-specific entrypoints to inject their own setup handling.
 */
export function setSetupStrategy(strategy: VoiceSessionSetupStrategy) {
  setupStrategy = strategy;
}

/** Returns the registered setup strategy, or throws explaining how to register one. */
export function ensureSetupStrategy(): VoiceSessionSetupStrategy {
  if (setupStrategy) {
    return setupStrategy;
  }
  throw missingRegistrationError("voice session setup strategy");
}

/**
 * Sets up a voice session for a WebRTC connection.
 * Platform-agnostic: extracts the input/output controllers that
 * WebRTCConnection already provides via LiveKit.
 */
export function setupWebRTCSession(
  connection: BaseConnection
): VoiceSessionSetupResult {
  if (!(connection instanceof WebRTCConnection)) {
    throw new Error(
      "setupWebRTCSession requires a WebRTCConnection. " +
        `Received: ${connection?.constructor?.name ?? typeof connection}`
    );
  }
  // LiveKit plays the audio itself, so the mode follows the active speaker
  const modeEmitter = new ModeEmitter();
  connection.onModeChange(mode => modeEmitter.emit(mode));
  return {
    connection,
    input: connection.input,
    output: connection.output,
    playbackEventTarget: null,
    modeEventTarget: modeEmitter,
    detach: async () => {},
  };
}
