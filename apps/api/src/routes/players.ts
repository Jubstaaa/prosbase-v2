import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getPlayers, getPlayerBySlug, getPlayerOverviewBySlug, getPlayerPentakillsBySlug, getPlayerRecords } from '../services/player.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const playersRoute = new Hono()

playersRoute.get('/', cache(120), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getPlayers({
        search: c.req.query('search'),
        role: c.req.query('role'),
        limit,
        offset,
    })
    return c.json(paginatedResponse(data, total, page, limit))
})

playersRoute.get('/:slug', cache(120), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/overview', cache(120), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerOverviewBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/records', cache(120), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerRecords(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/pentakills', cache(120), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerPentakillsBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

export { playersRoute }
