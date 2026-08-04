import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { MIN_QUERY_LENGTH, search } from '../services/search.service.ts'

const EMPTY = { players: [], teams: [], leagues: [], champions: [], summoners: [] }

const searchRoute = new Hono()

searchRoute.get(
    '/',
    cache(60, (c) => `search:${(c.req.query('q') ?? '').trim().toLowerCase()}`),
    async (c) => {
        const q = (c.req.query('q') ?? '').trim()
        if (q.length < MIN_QUERY_LENGTH) return c.json(EMPTY)
        return c.json(await search(q))
    },
)

export { searchRoute }
