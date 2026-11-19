import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { declaredQuery } from '../middleware/validate.ts'
import {
    getPlayers,
    getPlayerBySlug,
    getPlayerOverviewBySlug,
    getPlayerPentakillsBySlug,
    getPlayerRecords,
    getPlayerStatsBySlug,
} from '../services/player.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const PLAYER_LIST_PARAMS = ['search', 'role', 'women', 'cursor', 'limit'] as const
const playerKey = queryKey('players')

const playersRoute = new Hono()
    .get('/', cache(120, queryKey('players', PLAYER_LIST_PARAMS)), declaredQuery(PLAYER_LIST_PARAMS), async (c) => {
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
    .get('/:slug', cache(120, playerKey), async (c) => {
        const slug = c.req.param('slug')
        if (!slug) return c.json({ error: 'Slug required' }, 400)
        const data = await getPlayerBySlug(slug)
        if (!data) return c.json({ error: 'Player not found' }, 404)
        return c.json(data)
    })
    .get('/:slug/overview', cache(120, playerKey), async (c) => {
        const slug = c.req.param('slug')
        if (!slug) return c.json({ error: 'Slug required' }, 400)
        const data = await getPlayerOverviewBySlug(slug)
        if (!data) return c.json({ error: 'Player not found' }, 404)
        return c.json(data)
    })
    .get('/:slug/records', cache(120, playerKey), async (c) => {
        const slug = c.req.param('slug')
        if (!slug) return c.json({ error: 'Slug required' }, 400)
        const data = await getPlayerRecords(slug)
        if (!data) return c.json({ error: 'Player not found' }, 404)
        return c.json(data)
    })
    .get('/:slug/pentakills', cache(120, playerKey), async (c) => {
        const slug = c.req.param('slug')
        if (!slug) return c.json({ error: 'Slug required' }, 400)
        const data = await getPlayerPentakillsBySlug(slug)
        if (!data) return c.json({ error: 'Player not found' }, 404)
        return c.json(data)
    })
    .get('/:slug/stats', cache(300, playerKey), async (c) => {
        const slug = c.req.param('slug')
        if (!slug) return c.json({ error: 'Slug required' }, 400)
        const data = await getPlayerStatsBySlug(slug)
        if (!data) return c.json({ error: 'Player not found' }, 404)
        return c.json(data)
    })

export { playersRoute }
