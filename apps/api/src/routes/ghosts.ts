import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { declaredQuery } from '../middleware/validate.ts'
import { getGhostPlayers } from '../services/ghost.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const GHOST_PARAMS = ['page', 'limit', 'search', 'region'] as const

const ghostsRoute = new Hono().get('/', cache(300, queryKey('ghosts', GHOST_PARAMS)), declaredQuery(GHOST_PARAMS), async (c) => {
    const { page, limit } = getPagination(c)
    const search = c.req.query('search')
    const region = c.req.query('region')

    const { data, total, lastUpdated } = await getGhostPlayers(page, limit, { search, region })
    return c.json(
        paginatedResponse(data, total, page, limit, {
            updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
            scope: region ? region.toUpperCase() : null,
            count: total,
            countLabel: 'accounts',
        }),
    )
})

export { ghostsRoute }
