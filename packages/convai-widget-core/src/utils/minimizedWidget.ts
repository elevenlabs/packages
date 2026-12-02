import type { SessionConfig } from "@elevenlabs/client";
import { agentIdOf } from "./agentId";

const STORAGE_KEY_PREFIX = "elevenlabs_convai_minimized_";

function storageKey(config: SessionConfig): string | null {
  const agentId = agentIdOf(config);
  return agentId ? STORAGE_KEY_PREFIX + agentId : null;
}

export function wasMinimized(config: SessionConfig): boolean {
  try {
    const key = storageKey(config);
    return !!key && sessionStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function rememberMinimized(config: SessionConfig, minimized: boolean) {
  try {
    const key = storageKey(config);
    if (!key) return;
    if (minimized) sessionStorage.setItem(key, "1");
    else sessionStorage.removeItem(key);
  } catch {
    // Without storage the chat reopens on the next page, as before.
  }
}
