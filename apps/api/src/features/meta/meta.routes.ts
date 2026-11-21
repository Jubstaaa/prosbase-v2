import { Hono } from 'hono'
import { z } from 'zod'
import { env } from '../../env.ts'
import { cache } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { resolveMeta } from './meta.service.ts'
import { notFoundMeta } from './meta-templates.ts'

// Real routes are a section plus a slug and a tab; nothing the site links to comes close.
const MAX_PATH_LENGTH = 200

// Only meta for a page that exists is stored: storing not-found meta would let anyone fill
// the cache Redis with one entry per junk path. A 503 (transient upstream failure) is never
// stored either, so one blip can't be replayed for the whole TTL.
const STORABLE_STATUSES = new Set<number | undefined>([undefined, 200, 301])
const metaStatus = z.object({ status: z.number().optional() })

const metaQuery = z.object({ path: z.string().catch('/') })

// The cache key and the lookup use the same path, so "pros" and "/pros" are one entry.
// An overlong path is never a page, so it is answered without a lookup.
function metaPath(raw: string | undefined): string | null {
    const path = raw || '/'
    if (path.length > MAX_PATH_LENGTH) return null
    return path.startsWith('/') ? path : `/${path}`
}

export const metaRoutes = new Hono().get(
    '/',
    cache({
        ttl: 300,
        key: (c) => `meta:${metaPath(c.req.query('path')) ?? 'overlong'}`,
        shouldCache: (body) => {
            const parsed = metaStatus.safeParse(JSON.parse(body))
            return parsed.success && STORABLE_STATUSES.has(parsed.data.status)
        },
    }),
    queryParams(metaQuery),
    async (c) => {
        const raw = c.req.valid('query').path
        const path = metaPath(raw)
        const meta = path ? await resolveMeta(env.SITE_URL, path) : notFoundMeta(env.SITE_URL, raw.slice(0, MAX_PATH_LENGTH))

        return c.json(meta, meta.status === 503 ? 503 : 200)
    },
)
