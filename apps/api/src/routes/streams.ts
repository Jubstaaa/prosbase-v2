import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { declaredQuery } from '../middleware/validate.ts'
import { getStreams } from '../services/stream.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'
import type { LiveStream, PaginatedResponse } from '@prosbase/types'

const STREAM_PARAMS = ['page', 'limit', 'search'] as const

const streamsRoute = new Hono().get('/', cache(30, queryKey('streams', STREAM_PARAMS)), declaredQuery(STREAM_PARAMS), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getStreams({
        search: c.req.query('search'),
        limit,
        offset,
    })
    const body: PaginatedResponse<LiveStream> = paginatedResponse(data, total, page, limit)
    return c.json(body)
})

export { streamsRoute }
