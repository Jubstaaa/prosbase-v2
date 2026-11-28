import type { Context } from 'hono'

import { Hono } from 'hono'
import { z } from 'zod'

import { cache } from '../../middleware/cache.ts'
import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { queryParams } from '../../middleware/validate.ts'
import { MIN_QUERY_LENGTH, search } from './search.service.ts'

const EMPTY = {
    champions: [],
    leagues: [],
    players: [],
    summoners: [],
    teams: [],
}

const MAX_QUERY_LENGTH = 64

const searchText = z
    .string()
    .catch('')
    .transform(value => value.trim().slice(0, MAX_QUERY_LENGTH))

function searchQuery(c: Context) {
    return searchText.parse(c.req.query('q'))
}

export const searchRoutes = new Hono().get(
    '/',
    cache({ key: c => `search:${searchQuery(c).toLowerCase()}`, ttl: 60 }),

    ipRateLimit('search', 60, 60_000),
    queryParams(z.object({ q: searchText })),
    async c => {
        const { q } = c.req.valid('query')
        if (q.length < MIN_QUERY_LENGTH) return c.json(EMPTY)
        return c.json(await search(q))
    }
)
