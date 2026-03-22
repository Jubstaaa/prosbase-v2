import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getStreams } from '../services/stream.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const streamsRoute = new Hono()

streamsRoute.get('/', cache(30), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getStreams({
        search: c.req.query('search'),
        limit,
        offset,
    })
    return c.json(paginatedResponse(data, total, page, limit))
})

export { streamsRoute }
