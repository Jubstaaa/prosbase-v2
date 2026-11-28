import type { Context } from 'hono'

import { Hono } from 'hono'
import { z } from 'zod'

import { cache } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getPopularChampions } from './champion-stats.service.ts'

const DEFAULT_LIMIT = 8
const MAX_LIMIT = 30

const limitSchema = z.coerce
    .number()
    .transform(value => Math.min(Math.max(Math.trunc(value), 1), MAX_LIMIT))
    .default(DEFAULT_LIMIT)
    .catch(DEFAULT_LIMIT)

const popularQuery = z.object({ limit: limitSchema })

function popularLimit(c: Context) {
    return limitSchema.parse(c.req.query('limit'))
}

export const championStatsRoutes = new Hono().get(
    '/popular',
    cache({ key: c => `champions:popular:${popularLimit(c)}`, ttl: 1800 }),
    queryParams(popularQuery),
    async c => {
        const { data, freshness } = await getPopularChampions(
            c.req.valid('query').limit
        )
        return c.json({ data, meta: { freshness } })
    }
)
