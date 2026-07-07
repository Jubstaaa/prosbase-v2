import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { resolveMeta } from '../services/meta.service.ts'

const SITE_URL = (process.env.SITE_URL ?? 'https://prosbase.com').replace(/\/+$/, '')

const metaRoute = new Hono()

metaRoute.get('/', cache(300, (c) => `meta:${c.req.query('path') ?? '/'}`), async (c) => {
    const raw = c.req.query('path') ?? '/'
    const path = raw.startsWith('/') ? raw : `/${raw}`
    const meta = await resolveMeta(SITE_URL, path)
    return c.json(meta)
})

export { metaRoute }
