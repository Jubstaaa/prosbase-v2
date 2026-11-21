import { Hono } from 'hono'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getGhostPlayers } from './ghosts.service.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'

const GHOST_PARAMS = ['page', 'limit', 'search', 'region'] as const
const ghostQuery = paginationQuery().extend({ search: optionalText, region: optionalText })

export const ghostsRoutes = new Hono().get(
    '/',
    cache({ ttl: 300, key: queryKey('ghosts', GHOST_PARAMS) }),
    queryParams(ghostQuery),
    async (c) => {
        const { page, limit, search, region } = c.req.valid('query')

        const { data, total, lastUpdated } = await getGhostPlayers({ search, region, limit, offset: pageOffset({ page, limit }) })
        return c.json(
            paginatedResponse(data, total, page, limit, {
                updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
                scope: region ? region.toUpperCase() : null,
                count: total,
                countLabel: 'accounts',
            }),
        )
    },
)
