import { Hono } from 'hono'
import { z } from 'zod'

import { flag, lenientInt, optionalText } from '@/lib/query-params.ts'
import { cache, queryKey } from '@/middleware/cache.ts'
import { ipRateLimit } from '@/middleware/rate-limit.ts'
import { queryParams, slugParam } from '@/middleware/validate.ts'

import { getPlayers } from './list.service.ts'
import { getPlayerOverviewBySlug } from './overview.service.ts'
import { getPlayerPentakillsBySlug } from './pentakills.service.ts'
import { getPlayerBySlug } from './profile.service.ts'
import { getPlayerRecords } from './records.service.ts'
import { getPlayerStatsBySlug } from './stats.service.ts'

const PLAYER_LIST_PARAMS = [
    'search',
    'role',
    'women',
    'cursor',
    'limit',
] as const
const playerKey = queryKey('players')

const playerListQuery = z.object({
    cursor: optionalText,
    limit: lenientInt(27, 200),
    role: optionalText,
    search: optionalText,
    women: flag,
})

export const playersRoutes = new Hono()
    .get(
        '/',
        cache({ key: queryKey('players', PLAYER_LIST_PARAMS), ttl: 120 }),
        queryParams(playerListQuery),
        async c => {
            return c.json(await getPlayers(c.req.valid('query')))
        }
    )
    .get('/:slug', cache({ key: playerKey, ttl: 120 }), slugParam, async c => {
        return c.json(await getPlayerBySlug(c.req.valid('param').slug))
    })
    .get(
        '/:slug/overview',
        cache({ key: playerKey, ttl: 120 }),
        ipRateLimit('player-overview', 60, 60_000),
        slugParam,
        async c => {
            return c.json(
                await getPlayerOverviewBySlug(c.req.valid('param').slug)
            )
        }
    )
    .get(
        '/:slug/records',
        cache({ key: playerKey, ttl: 120 }),
        slugParam,
        async c => {
            return c.json(await getPlayerRecords(c.req.valid('param').slug))
        }
    )
    .get(
        '/:slug/pentakills',
        cache({ key: playerKey, ttl: 120 }),
        slugParam,
        async c => {
            return c.json(
                await getPlayerPentakillsBySlug(c.req.valid('param').slug)
            )
        }
    )
    .get(
        '/:slug/stats',
        cache({ key: playerKey, ttl: 300 }),
        slugParam,
        async c => {
            return c.json(await getPlayerStatsBySlug(c.req.valid('param').slug))
        }
    )
