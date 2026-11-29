import { Hono } from 'hono'

import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getGhostPlayers } from './ghosts.service.ts'

const GHOST_PARAMS = ['page', 'limit', 'search', 'region'] as const
const ghostQuery = paginationQuery().extend({
    region: optionalText,
    search: optionalText,
})

export const ghostsRoutes = new Hono().get(
    '/',
    cache({ key: queryKey('ghosts', GHOST_PARAMS), ttl: 300 }),
    queryParams(ghostQuery),
    async c => {
        const { limit, page, region, search } = c.req.valid('query')

        const { data, lastUpdated, total } = await getGhostPlayers({
            limit,
            offset: pageOffset({ limit, page }),
            region,
            search,
        })
        return c.json(
            paginatedResponse({
                data,
                freshness: {
                    count: total,
                    countLabel: 'accounts',
                    scope: region ? region.toUpperCase() : null,
                    updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
                },
                limit,
                page,
                total,
            })
        )
    }
)
