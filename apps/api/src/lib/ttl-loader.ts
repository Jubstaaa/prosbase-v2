import { LRUCache } from 'lru-cache'

export interface TtlLoader<T> {
    (): Promise<T>

    clear: () => void
}

interface TtlLoaderOptions {
    retryAfterFailureMs?: number
    serveStale?: boolean
}

export function ttlLoader<T extends object>(
    ttlMs: number,
    load: () => Promise<T>,
    { retryAfterFailureMs = 60_000, serveStale = false }: TtlLoaderOptions = {}
): TtlLoader<T> {
    const cache = new LRUCache<'value', T>({
        allowStale: serveStale,
        fetchMethod: async (_key, stale, { options }) => {
            try {
                return await load()
            } catch (error) {
                if (!serveStale || stale === undefined) throw error

                options.ttl = Math.min(ttlMs, retryAfterFailureMs)
                return stale
            }
        },
        max: 1,
        ttl: ttlMs,
    })

    const get = async () => {
        const value = await cache.fetch('value')

        if (value === undefined) throw new Error('Cached load was aborted')
        return value
    }
    return Object.assign(get, {
        clear: () => {
            cache.clear()
        },
    })
}
