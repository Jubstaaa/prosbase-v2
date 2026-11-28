import { LRUCache } from 'lru-cache'

// A single value that is loaded on first use and reloaded once it is older than `ttlMs`.
// Concurrent callers during a load share it, so an expiring value costs one reload rather
// than one per waiting request. A failed load is dropped, so the next call retries it.
export interface TtlLoader<T> {
    (): Promise<T>
    // Module-level caches outlive a single test; a test that controls the clock must start empty.
    clear: () => void
}

interface TtlLoaderOptions {
    // For values that are slow to build and fine to serve late: an expired value is returned
    // at once while one reload runs behind it, and a failed reload keeps the last good value
    // for `retryAfterFailureMs` before trying again. Only a first load that fails reaches
    // the caller, which then retries on its next call. A failed reload reaches no caller, so
    // `load` must log its own failures.
    serveStale?: boolean
    retryAfterFailureMs?: number
}

export function ttlLoader<T extends NonNullable<unknown>>(
    ttlMs: number,
    load: () => Promise<T>,
    { serveStale = false, retryAfterFailureMs = 60_000 }: TtlLoaderOptions = {},
): TtlLoader<T> {
    const cache = new LRUCache<'value', T>({
        max: 1,
        ttl: ttlMs,
        allowStale: serveStale,
        fetchMethod: async (_key, stale, { options }) => {
            try {
                return await load()
            } catch (error) {
                if (!serveStale || stale === undefined) throw error
                // lru-cache stores what fetchMethod returns with these options, so the last good
                // value comes back with a short TTL: the next reload waits instead of running
                // on every request while the source is down.
                options.ttl = Math.min(ttlMs, retryAfterFailureMs)
                return stale
            }
        },
    })

    const get = async () => {
        const value = await cache.fetch('value')
        // fetch() resolves undefined only for an aborted load, and nothing here aborts one.
        if (value === undefined) throw new Error('Cached load was aborted')
        return value
    }
    return Object.assign(get, { clear: () => cache.clear() })
}
