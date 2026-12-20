import type { SessionConfig } from "@elevenlabs/client";

export function agentIdOf(config: SessionConfig): string | null {
  try {
    return (
      config.agentId ??
      (config.signedUrl
        ? new URL(config.signedUrl).searchParams.get("agent_id")
        : null)
    );
  } catch {
    return null;
  }
}
