import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getGhostPlayers } from '../services/ghost.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const ghostsRoute = new Hono()

ghostsRoute.get('/', cache(300, (c) => {
    const q = c.req.query()
    return `ghosts:${q.region || 'all'}:${q.search || ''}:${q.page || '1'}:${q.limit || '20'}`
}), async (c) => {
    const { page, limit } = getPagination(c)
    const search = c.req.query('search')
    const region = c.req.query('region')
    
    const { data, total } = await getGhostPlayers(page, limit, { search, region })
    return c.json(paginatedResponse(data, total, page, limit))
})

export { ghostsRoute }
