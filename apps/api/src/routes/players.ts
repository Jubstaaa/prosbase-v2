import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import {
    getPlayers,
    getPlayerBySlug,
    getPlayerOverviewBySlug,
    getPlayerPentakillsBySlug,
    getPlayerRecords,
    getPlayerStatsBySlug,
} from '../services/player.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const playersRoute = new Hono()
const playerKey = queryKey('players')

playersRoute.get('/', cache(120, queryKey('players', ['search', 'role', 'women', 'cursor', 'limit'])), async (c) => {
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit')) || 27))
    const result = await getPlayers({
        search: c.req.query('search'),
        role: c.req.query('role'),
        women: c.req.query('women') === 'true',
        cursor: c.req.query('cursor'),
        limit,
    })
    return c.json(result)
})

playersRoute.get('/:slug', cache(120, playerKey), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/overview', cache(120, playerKey), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerOverviewBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/records', cache(120, playerKey), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerRecords(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/pentakills', cache(120, playerKey), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerPentakillsBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

playersRoute.get('/:slug/stats', cache(300, playerKey), async (c) => {
    const slug = c.req.param('slug')
    if (!slug) return c.json({ error: 'Slug required' }, 400)
    const data = await getPlayerStatsBySlug(slug)
    if (!data) return c.json({ error: 'Player not found' }, 404)
    return c.json(data)
})

export { playersRoute }
