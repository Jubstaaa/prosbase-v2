import { LRUCache } from 'lru-cache'

// A single value that is loaded on first use and reloaded once it is older than `ttlMs`.
// Concurrent callers during a load share it, so an expiring value costs one reload rather
// than one per waiting request. A failed load is dropped, so the next call retries it.
export interface TtlLoader<T> {
    (): Promise<T>
    // Module-level caches outlive a single test; a test that controls the clock must start empty.
    clear: () => void
}

export function ttlLoader<T extends NonNullable<unknown>>(ttlMs: number, load: () => Promise<T>): TtlLoader<T> {
    const cache = new LRUCache<'value', T>({ max: 1, ttl: ttlMs, fetchMethod: () => load() })

    const get = async () => {
        const value = await cache.fetch('value')
        // fetch() resolves undefined only for an aborted load, and nothing here aborts one.
        if (value === undefined) throw new Error('Cached load was aborted')
        return value
    }
    return Object.assign(get, { clear: () => cache.clear() })
}
