import { Hono } from 'hono'
import { getGhostPlayers } from '../services/ghost.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const ghostsRoute = new Hono()

ghostsRoute.get('/', async (c) => {
    const { page, limit } = getPagination(c)
    const search = c.req.query('search')
    const region = c.req.query('region')
    
    const { data, total } = await getGhostPlayers(page, limit, { search, region })
    return c.json(paginatedResponse(data, total, page, limit))
})

export { ghostsRoute }
