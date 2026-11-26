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
    // instead of dropping it. Only the very first load makes a caller wait or fail.
    serveStale?: boolean
}

export function ttlLoader<T extends NonNullable<unknown>>(
    ttlMs: number,
    load: () => Promise<T>,
    { serveStale = false }: TtlLoaderOptions = {},
): TtlLoader<T> {
    // With serveStale a rejected load resolves undefined instead of rejecting, so the error is
    // kept here for the caller that had no stale value to fall back on.
    let lastError: unknown
    const cache = new LRUCache<'value', T>({
        max: 1,
        ttl: ttlMs,
        fetchMethod: () =>
            load().catch((error: unknown) => {
                lastError = error
                throw error
            }),
        allowStale: serveStale,
        noDeleteOnFetchRejection: serveStale,
        allowStaleOnFetchRejection: serveStale,
    })

    const get = async () => {
        const value = await cache.fetch('value')
        // fetch() resolves undefined for a failed first load under serveStale, or an aborted
        // one, and nothing here aborts a load.
        if (value === undefined) throw lastError instanceof Error ? lastError : new Error('Cached load failed or was aborted')
        return value
    }
    return Object.assign(get, { clear: () => cache.clear() })
}
