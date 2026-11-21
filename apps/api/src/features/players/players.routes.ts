import { Hono } from 'hono'
import { z } from 'zod'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams, slugParam } from '../../middleware/validate.ts'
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
    .get('/', cache({ ttl: 120, key: queryKey('players', PLAYER_LIST_PARAMS) }), queryParams(playerListQuery), async (c) => {
        return c.json(await getPlayers(c.req.valid('query')))
    })
    .get('/:slug', cache({ ttl: 120, key: playerKey }), slugParam, async (c) => {
        return c.json(await getPlayerBySlug(c.req.valid('param').slug))
    })
    .get('/:slug/overview', cache({ ttl: 120, key: playerKey }), slugParam, async (c) => {
        return c.json(await getPlayerOverviewBySlug(c.req.valid('param').slug))
    })
    .get('/:slug/records', cache({ ttl: 120, key: playerKey }), slugParam, async (c) => {
        return c.json(await getPlayerRecords(c.req.valid('param').slug))
    })
    .get('/:slug/pentakills', cache({ ttl: 120, key: playerKey }), slugParam, async (c) => {
        return c.json(await getPlayerPentakillsBySlug(c.req.valid('param').slug))
    })
    .get('/:slug/stats', cache({ ttl: 300, key: playerKey }), slugParam, async (c) => {
        return c.json(await getPlayerStatsBySlug(c.req.valid('param').slug))
    })
