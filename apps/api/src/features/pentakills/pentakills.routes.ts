import { Hono } from 'hono'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getPentakills, getPentakillVideos } from './pentakill.service.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'

const PENTAKILL_PARAMS = ['page', 'limit', 'search'] as const
const VIDEO_PARAMS = ['page', 'limit', 'player'] as const
const pentakillQuery = paginationQuery().extend({ search: optionalText })
const videoQuery = paginationQuery().extend({ player: optionalText })

const pentakillsRoute = new Hono()
    .get('/', cache(120, queryKey('pentakills', PENTAKILL_PARAMS)), queryParams(pentakillQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const { data, total } = await getPentakills({ search, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/videos', cache(120, queryKey('pentakills', VIDEO_PARAMS)), queryParams(videoQuery), async (c) => {
        const { page, limit, player } = c.req.valid('query')
        const { data, total } = await getPentakillVideos({ playerSlug: player, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })

export { pentakillsRoute }
