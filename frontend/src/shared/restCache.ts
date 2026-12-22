/**
 * Tiny stale-while-revalidate cache for admin GET requests.
 *
 * The admin shell mounts one tab at a time, so switching tabs remounts the
 * component and (before this) refetched everything from scratch every time.
 * A short-lived in-memory cache makes a revisit instant while the component
 * still refreshes in the background, so the data never goes stale.
 *
 * Scope: one browser tab, one page load. Nothing is persisted, so a hard
 * refresh always starts clean.
 */

type CacheEntry = { at: number; data: unknown }

const store = new Map<string, CacheEntry>()

/** Default freshness window for list/dashboard payloads. */
export const REST_CACHE_TTL = 45_000

export function cacheGet<T = unknown>(key: string, ttlMs: number = REST_CACHE_TTL): T | undefined {
  const entry = store.get(key)
  if (!entry) return undefined
  if (Date.now() - entry.at > ttlMs) {
    store.delete(key)
    return undefined
  }
  return entry.data as T
}

export function cacheSet(key: string, data: unknown): void {
  store.set(key, { at: Date.now(), data })
}

export function cacheBust(prefix?: string): void {
  if (!prefix) {
    store.clear()
    return
  }
  for (const key of Array.from(store.keys())) {
    if (key.startsWith(prefix)) store.delete(key)
  }
}
