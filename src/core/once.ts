import { MAIN_SCREEN } from "./screens.ts";
import type { PlayOptions, PlayResult, WelcomeController } from "./types.ts";

/** Where {@linkcode playOnce} remembers that the transition has played. */
export interface StorageOptions {
  /** Storage key used to remember that the welcome transition has already played. */
  key?: string;
  /** Where to store the flag: `"session"` (default), `"local"`, or a custom `Storage`. */
  storage?: "session" | "local" | Storage;
}

/** Playback and storage options for {@linkcode playOnce}. */
export interface PlayOnceOptions extends PlayOptions, StorageOptions {}

const defaultStorageKey = "xolo:seen";

function resolveStorage(
  storage: StorageOptions["storage"] = "session",
): Storage | undefined {
  try {
    if (typeof storage === "object" && storage !== null) return storage;
    return storage === "local"
      ? globalThis.localStorage
      : globalThis.sessionStorage;
  } catch {
    return undefined;
  }
}

/** Play the welcome transition at most once per storage scope (session by default). */
export async function playOnce(
  controller: WelcomeController,
  options: PlayOnceOptions = {},
): Promise<PlayResult> {
  const key = options.key ?? defaultStorageKey;
  const store = resolveStorage(options.storage);
  try {
    if (store?.getItem(key) === "1") {
      return { screen: MAIN_SCREEN, reason: "skipped" };
    }
  } catch {
    // Ignore storage read errors (e.g. private mode restrictions) and play normally.
  }

  const result = await controller.play(options);
  if (
    result.reason === "complete" ||
    result.reason === "skipped" ||
    result.reason === "reduced-motion"
  ) {
    try {
      store?.setItem(key, "1");
    } catch {
      // Ignore storage write errors.
    }
  }
  return result;
}

/** Clear the remembered flag so `playOnce` will play again. */
export function resetPlayed(options: StorageOptions = {}): void {
  const key = options.key ?? defaultStorageKey;
  const store = resolveStorage(options.storage);
  try {
    store?.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}
