import { Hono } from 'hono'
import { z } from 'zod'
import { env } from '../env.ts'
import { cache } from '../middleware/cache.ts'
import { queryParams } from '../middleware/validate.ts'
import { resolveMeta } from '../services/meta.service.ts'

const metaQuery = z.object({ path: z.string().catch('/') })

const metaRoute = new Hono().get(
    '/',
    cache(300, (c) => `meta:${c.req.query('path') ?? '/'}`),
    queryParams(metaQuery),
    async (c) => {
        const raw = c.req.valid('query').path
        const path = raw.startsWith('/') ? raw : `/${raw}`
        const meta = await resolveMeta(env.SITE_URL, path)

        // 503 keeps a transient upstream failure out of the redis cache, so one blip
        // can't be replayed as "temporarily unavailable" for the whole 5 minute TTL.
        return c.json(meta, meta.status === 503 ? 503 : 200)
    },
)

export { metaRoute }
