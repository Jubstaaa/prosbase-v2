import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { declaredQuery } from '../middleware/validate.ts'
import { getPentakills, getPentakillVideos } from '../services/pentakill.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const PENTAKILL_PARAMS = ['page', 'limit', 'search'] as const
const VIDEO_PARAMS = ['page', 'limit', 'player'] as const

const pentakillsRoute = new Hono()
    .get('/', cache(120, queryKey('pentakills', PENTAKILL_PARAMS)), declaredQuery(PENTAKILL_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c)
        const { data, total } = await getPentakills({
            search: c.req.query('search'),
            limit,
            offset,
        })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/videos', cache(120, queryKey('pentakills', VIDEO_PARAMS)), declaredQuery(VIDEO_PARAMS), async (c) => {
        const { page, limit, offset } = getPagination(c)
        const { data, total } = await getPentakillVideos({
            playerSlug: c.req.query('player'),
            limit,
            offset,
        })
        return c.json(paginatedResponse(data, total, page, limit))
    })

export { pentakillsRoute }
