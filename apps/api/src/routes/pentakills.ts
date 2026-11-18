import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { getPentakills, getPentakillVideos } from '../services/pentakill.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const pentakillsRoute = new Hono()

pentakillsRoute.get('/', cache(120, queryKey('pentakills', ['page', 'limit', 'search'])), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getPentakills({
        search: c.req.query('search'),
        limit,
        offset,
    })
    return c.json(paginatedResponse(data, total, page, limit))
})

pentakillsRoute.get('/videos', cache(120, queryKey('pentakills', ['page', 'limit', 'player'])), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getPentakillVideos({
        playerSlug: c.req.query('player'),
        limit,
        offset,
    })
    return c.json(paginatedResponse(data, total, page, limit))
})

export { pentakillsRoute }
