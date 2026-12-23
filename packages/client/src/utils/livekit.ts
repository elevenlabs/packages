import type * as LiveKitModule from "livekit-client";

/**
 * livekit-client is most of this package's size, and only WebRTC sessions
 * need it, so it is loaded on demand: WebSocket, text-only and Scribe users
 * never download it when their bundler splits dynamic imports.
 */
export type LiveKit = typeof LiveKitModule;

let loaded: LiveKit | undefined;
let loading: Promise<LiveKit> | undefined;

/** Loads livekit-client once. A failed load can be retried. */
export function loadLiveKit(): Promise<LiveKit> {
  loading ??= import("livekit-client").then(
    module => (loaded = module),
    (error: unknown) => {
      loading = undefined;
      throw error;
    }
  );
  return loading;
}

/** livekit-client, once {@link loadLiveKit} has resolved. */
export function liveKit(): LiveKit {
  if (!loaded) {
    throw new Error(
      "livekit-client is not loaded yet: await loadLiveKit() first"
    );
  }
  return loaded;
}
