import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { getStreams } from '../services/stream.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'
import type { LiveStream, PaginatedResponse } from '@prosbase/types'

const streamsRoute = new Hono()

streamsRoute.get('/', cache(30, queryKey('streams', ['page', 'limit', 'search'])), async (c) => {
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
