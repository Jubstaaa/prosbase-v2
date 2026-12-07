import type { RouteMeta } from '@prosbase/shared/api'
import type { Logger } from '@prosbase/shared/logger'

import { LRUCache } from 'lru-cache'

const META_TIMEOUT_MS = 5000
const META_CACHE_LIMIT = 5000
const META_FRESH_MS = 60_000

export interface MetaLookupOptions {
    apiOrigin: string
    fetchApi?: (request: Request) => Promise<Response>
    logger: Pick<Logger, 'error'>
}

class UncachedMeta extends Error {
    constructor(readonly meta: RouteMeta) {
        super(`meta status ${meta.status}`)
    }
}

export function createMetaLookup({
    apiOrigin,
    fetchApi = fetch,
    logger,
}: MetaLookupOptions): (path: string) => Promise<RouteMeta | undefined> {
    const cache = new LRUCache<string, RouteMeta>({
        fetchMethod: async (path, _stale, { signal }) => {
            const res = await fetchApi(
                new Request(
                    `${apiOrigin}/api/meta?path=${encodeURIComponent(path)}`,
                    {
                        signal: AbortSignal.any([
                            signal,
                            AbortSignal.timeout(META_TIMEOUT_MS),
                        ]),
                    }
                )
            )
            if (!res.ok) throw new Error(`status ${res.status}`)
            const meta = (await res.json()) as RouteMeta
            if (meta.status && meta.status !== 200) throw new UncachedMeta(meta)
            return meta
        },
        max: META_CACHE_LIMIT,
        noDeleteOnFetchRejection: true,
        noDeleteOnStaleGet: true,
        ttl: META_FRESH_MS,
    })

    return async path => {
        try {
            return await cache.fetch(path)
        } catch (error) {
            if (error instanceof UncachedMeta) return error.meta
            logger.error({ err: error, path }, 'meta lookup failed')
            return cache.get(path, { allowStale: true })
        }
    }
}
