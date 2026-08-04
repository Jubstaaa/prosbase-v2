import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getPopularChampions } from '../services/champion-stats.service.ts'

const DEFAULT_LIMIT = 8
const MAX_LIMIT = 30

const championStatsRoute = new Hono()

// 30 minute cache: the aggregate is a ~350ms scan and pick rates move slowly.
championStatsRoute.get(
    '/popular',
    cache(1800, (c) => `champions:popular:${c.req.query('limit') ?? DEFAULT_LIMIT}`),
    async (c) => {
        const requested = Number(c.req.query('limit') ?? DEFAULT_LIMIT)
        const limit = Number.isFinite(requested)
            ? Math.min(Math.max(Math.trunc(requested), 1), MAX_LIMIT)
            : DEFAULT_LIMIT

        const { data, freshness } = await getPopularChampions(limit)
        return c.json({ data, meta: { freshness } })
    },
)

export { championStatsRoute }
