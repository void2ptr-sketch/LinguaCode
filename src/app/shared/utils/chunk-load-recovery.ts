/**
 * Detection and recovery for stale lazy-loaded chunks.
 *
 * @remarks
 * Every lazy route (`loadComponent`) is compiled into a hashed chunk. After a
 * new build or deploy the chunks referenced by an already opened page no
 * longer exist, so navigation fails with
 * `Failed to fetch dynamically imported module` / `ChunkLoadError`.
 * Reloading the page fetches a fresh entry point with up-to-date chunk names.
 *
 * The reload is guarded by a cooldown stored in `sessionStorage` so a
 * genuinely missing chunk (e.g. a broken deploy) cannot trigger an endless
 * reload loop.
 */

/** sessionStorage key holding the timestamp of the last recovery reload. */
export const CHUNK_RELOAD_STORAGE_KEY = 'lingua-code.stale-chunk-reload-at';

/** Minimum delay between two automatic recovery reloads (ms). */
export const CHUNK_RELOAD_COOLDOWN_MS = 10_000;

/** Minimal storage contract so the guard can be tested without a browser. */
export type ReloadGuardStorage = Pick<Storage, 'getItem' | 'setItem'>;

const CHUNK_ERROR_PATTERNS: readonly RegExp[] = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
];

/**
 * Whether an error means that a lazily loaded chunk could not be downloaded.
 *
 * @param error - Error value caught by the global handler or a router event.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (error === null || error === undefined) {
    return false;
  }

  if (
    typeof error === 'object' &&
    'name' in error &&
    (error as { name?: unknown }).name === 'ChunkLoadError'
  ) {
    return true;
  }

  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';

  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

/**
 * Checks the reload guard and records a new reload attempt.
 *
 * @param now - Current timestamp; injectable for tests.
 * @param storage - Storage used for the guard; defaults to `sessionStorage`.
 * @param cooldownMs - Minimum delay between reloads.
 * @returns `true` when the caller may reload; `false` when a reload was
 * already attempted within the cooldown or storage is unavailable.
 */
export function shouldReloadForStaleChunk(
  now: number = Date.now(),
  storage: ReloadGuardStorage | null = getSessionStorage(),
  cooldownMs: number = CHUNK_RELOAD_COOLDOWN_MS,
): boolean {
  if (!storage) {
    return false;
  }

  try {
    const lastAttempt = Number(storage.getItem(CHUNK_RELOAD_STORAGE_KEY) ?? 0);
    if (Number.isFinite(lastAttempt) && lastAttempt > 0 && now - lastAttempt < cooldownMs) {
      return false;
    }

    storage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/**
 * Attempts a guarded page reload after a chunk load failure.
 *
 * @param now - Current timestamp; injectable for tests.
 * @param reload - Reload callback; injectable for tests.
 * @returns `true` when the reload was triggered.
 */
export function recoverFromChunkLoadError(
  now: number = Date.now(),
  reload: () => void = reloadPage,
): boolean {
  if (!shouldReloadForStaleChunk(now)) {
    return false;
  }

  reload();
  return true;
}

function reloadPage(): void {
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

function getSessionStorage(): ReloadGuardStorage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}
