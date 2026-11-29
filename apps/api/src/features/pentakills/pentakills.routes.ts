import { Hono } from 'hono'

import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getPentakills, getPentakillVideos } from './pentakills.service.ts'

const PENTAKILL_PARAMS = ['page', 'limit', 'search'] as const
const VIDEO_PARAMS = ['page', 'limit', 'player'] as const
const pentakillQuery = paginationQuery().extend({ search: optionalText })
const videoQuery = paginationQuery().extend({ player: optionalText })

export const pentakillsRoutes = new Hono()
    .get(
        '/',
        cache({ key: queryKey('pentakills', PENTAKILL_PARAMS), ttl: 120 }),
        queryParams(pentakillQuery),
        async c => {
            const { limit, page, search } = c.req.valid('query')
            const { data, total } = await getPentakills({
                limit,
                offset: pageOffset({ limit, page }),
                search,
            })
            return c.json(paginatedResponse({ data, limit, page, total }))
        }
    )
    .get(
        '/videos',
        cache({ key: queryKey('pentakills', VIDEO_PARAMS), ttl: 120 }),
        queryParams(videoQuery),
        async c => {
            const { limit, page, player } = c.req.valid('query')
            const { data, total } = await getPentakillVideos({
                limit,
                offset: pageOffset({ limit, page }),
                playerSlug: player,
            })
            return c.json(paginatedResponse({ data, limit, page, total }))
        }
    )
