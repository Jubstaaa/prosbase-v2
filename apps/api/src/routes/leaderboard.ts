import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { ipRateLimit } from '../middleware/rate-limit.ts'
import { declaredQuery } from '../middleware/validate.ts'
import { getLeaderboard } from '../services/leaderboard.service.ts'
import { getPagination, paginatedResponse, parseArrayParam, parseStringArrayParam } from '../lib/utils.ts'
import { SHARED_REDIS_KEYS } from '@prosbase/types'
import type { LeaderboardResponse } from '@prosbase/types'

const LEADERBOARD_PARAMS = [
    'page',
    'limit',
    'search',
    'region',
    'role',
    'hasTeam',
    'league',
    'country',
    'team',
    'women',
    'version',
] as const

// The limit sits behind the cache: a miss runs the full ranking query, a hit costs nothing.
const leaderboard = new Hono().get(
    '/',
    cache(120, queryKey(SHARED_REDIS_KEYS.leaderboardCachePrefix, LEADERBOARD_PARAMS)),
    ipRateLimit('leaderboard', 60, 60_000),
    declaredQuery(LEADERBOARD_PARAMS),
    async (c) => {
        const { page, limit, offset } = getPagination(c)

        const { data, total, version, lastUpdated } = await getLeaderboard({
            search: c.req.query('search'),
            regionCodes: parseStringArrayParam(c.req.query('region')),
            roles: parseStringArrayParam(c.req.query('role')),
            hasTeam: c.req.query('hasTeam'),
            leagueIds: parseArrayParam(c.req.query('league')),
            countryCodes: parseStringArrayParam(c.req.query('country')),
            teamIds: parseArrayParam(c.req.query('team')),
            women: c.req.query('women') === 'true',
            version: c.req.query('version'),
            limit,
            offset,
        })

        const res = paginatedResponse(data, total, page, limit, {
            updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
            count: total,
            countLabel: 'pro accounts',
        })
        const body: LeaderboardResponse = { ...res, meta: { ...res.meta, version } }
        return c.json(body)
    },
)

export { leaderboard }
