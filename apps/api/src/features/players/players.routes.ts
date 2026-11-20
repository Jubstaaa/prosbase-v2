import { Hono } from 'hono'
import { z } from 'zod'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { flag, lenientInt, optionalText } from '../../lib/query-params.ts'
import { getPlayers } from './list.service.ts'
import { getPlayerOverviewBySlug } from './overview.service.ts'
import { getPlayerPentakillsBySlug } from './pentakills.service.ts'
import { getPlayerBySlug } from './profile.service.ts'
import { getPlayerRecords } from './records.service.ts'
import { getPlayerStatsBySlug } from './stats.service.ts'

const PLAYER_LIST_PARAMS = ['search', 'role', 'women', 'cursor', 'limit'] as const
const playerKey = queryKey('players')

const playerListQuery = z.object({
    search: optionalText,
    role: optionalText,
    women: flag,
    cursor: optionalText,
    limit: lenientInt(27, 200),
})

export const playersRoutes = new Hono()
    .get('/', cache(120, queryKey('players', PLAYER_LIST_PARAMS)), queryParams(playerListQuery), async (c) => {
        return c.json(await getPlayers(c.req.valid('query')))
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
