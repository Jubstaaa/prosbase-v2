import { Hono } from 'hono'
import type { Context } from 'hono'
import { z } from 'zod'
import { cache } from '../middleware/cache.ts'
import { queryParams } from '../middleware/validate.ts'
import { getPopularChampions } from '../services/champion-stats.service.ts'

const DEFAULT_LIMIT = 8
const MAX_LIMIT = 30

// Lenient on purpose: anything unreadable is the default and anything out of range is
// clamped, so every request maps onto one of MAX_LIMIT cache entries.
const limitSchema = z.coerce
    .number()
    .transform((value) => Math.min(Math.max(Math.trunc(value), 1), MAX_LIMIT))
    .default(DEFAULT_LIMIT)
    .catch(DEFAULT_LIMIT)

const popularQuery = z.object({ limit: limitSchema })

function popularLimit(c: Context) {
    return limitSchema.parse(c.req.query('limit'))
}

// 30 minute cache: the aggregate is a ~350ms scan and pick rates move slowly.
const championStatsRoute = new Hono().get(
    '/popular',
    cache(1800, (c) => `champions:popular:${popularLimit(c)}`),
    queryParams(popularQuery),
    async (c) => {
        const { data, freshness } = await getPopularChampions(c.req.valid('query').limit)
        return c.json({ data, meta: { freshness } })
    },
)

export { championStatsRoute }
