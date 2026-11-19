import { Hono } from 'hono'
import type { Context } from 'hono'
import { z } from 'zod'
import { cache } from '../middleware/cache.ts'
import { ipRateLimit } from '../middleware/rate-limit.ts'
import { queryParams } from '../middleware/validate.ts'
import { MIN_QUERY_LENGTH, search } from '../services/search.service.ts'

const EMPTY = { players: [], teams: [], leagues: [], champions: [], summoners: [] }

const MAX_QUERY_LENGTH = 64

const searchText = z
    .string()
    .catch('')
    .transform((value) => value.trim().slice(0, MAX_QUERY_LENGTH))

function searchQuery(c: Context) {
    return searchText.parse(c.req.query('q'))
}

const searchRoute = new Hono().get(
    '/',
    cache(60, (c) => `search:${searchQuery(c).toLowerCase()}`),
    // Behind the cache, so only searches that reach the database count. Every distinct
    // string is a miss; a person typing in the command palette stays well under this.
    ipRateLimit('search', 60, 60_000),
    queryParams(z.object({ q: searchText })),
    async (c) => {
        const { q } = c.req.valid('query')
        if (q.length < MIN_QUERY_LENGTH) return c.json(EMPTY)
        return c.json(await search(q))
    },
)

export { searchRoute }
