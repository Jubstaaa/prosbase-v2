import { Hono } from 'hono'
import type { Context } from 'hono'
import { cache } from '../middleware/cache.ts'
import { ipRateLimit } from '../middleware/rate-limit.ts'
import { declaredQuery } from '../middleware/validate.ts'
import { MIN_QUERY_LENGTH, search } from '../services/search.service.ts'

const EMPTY = { players: [], teams: [], leagues: [], champions: [], summoners: [] }

const MAX_QUERY_LENGTH = 64

function searchQuery(c: Context) {
    return (c.req.query('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH)
}

const searchRoute = new Hono().get(
    '/',
    cache(60, (c) => `search:${searchQuery(c).toLowerCase()}`),
    // Behind the cache, so only searches that reach the database count. Every distinct
    // string is a miss; a person typing in the command palette stays well under this.
    ipRateLimit('search', 60, 60_000),
    declaredQuery(['q']),
    async (c) => {
        const q = searchQuery(c)
        if (q.length < MIN_QUERY_LENGTH) return c.json(EMPTY)
        return c.json(await search(q))
    },
)

export { searchRoute }
