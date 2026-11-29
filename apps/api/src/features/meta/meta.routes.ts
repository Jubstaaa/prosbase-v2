import { Hono } from 'hono'
import { z } from 'zod'

import { env } from '../../env.ts'
import { cache } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { resolveMeta } from './meta.service.ts'
import { notFoundMeta } from './templates/status-pages.ts'

const MAX_PATH_LENGTH = 200

const STORABLE_STATUSES = new Set<number | undefined>([200, 301, undefined])
const metaStatus = z.object({ status: z.number().optional() })

const metaQuery = z.object({ path: z.string().catch('/') })

function metaPath(raw: string | undefined): null | string {
    const path = raw || '/'
    if (path.length > MAX_PATH_LENGTH) return null
    return path.startsWith('/') ? path : `/${path}`
}

export const metaRoutes = new Hono().get(
    '/',
    cache({
        key: c => `meta:${metaPath(c.req.query('path')) ?? 'overlong'}`,
        shouldCache: body => {
            const parsed = metaStatus.safeParse(JSON.parse(body))
            return parsed.success && STORABLE_STATUSES.has(parsed.data.status)
        },
        ttl: 300,
    }),
    queryParams(metaQuery),
    async c => {
        const raw = c.req.valid('query').path
        const path = metaPath(raw)
        const meta = path
            ? await resolveMeta(env.SITE_URL, path)
            : notFoundMeta(env.SITE_URL, raw.slice(0, MAX_PATH_LENGTH))

        return c.json(meta, meta.status === 503 ? 503 : 200)
    }
)
