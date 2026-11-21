import { Hono } from 'hono'
import { z } from 'zod'
import { cache, queryKey } from '../../middleware/cache.ts'
import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getLeaderboard } from './leaderboard.service.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { flag, idList, optionalText, paginationQuery, textList } from '../../lib/query-params.ts'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import type { LeaderboardResponse } from '@prosbase/shared'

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

const leaderboardQuery = paginationQuery().extend({
    search: optionalText,
    region: textList,
    role: textList,
    hasTeam: z
        .string()
        .pipe(z.enum(['true', 'false']))
        .transform((value) => value === 'true')
        .optional()
        .catch(undefined),
    league: idList,
    country: textList,
    team: idList,
    women: flag,
    version: optionalText,
})

// The limit sits behind the cache: a miss runs the full ranking query, a hit costs nothing.
export const leaderboardRoutes = new Hono().get(
    '/',
    cache({ ttl: 120, key: queryKey(SHARED_REDIS_KEYS.leaderboardCachePrefix, LEADERBOARD_PARAMS) }),
    ipRateLimit('leaderboard', 60, 60_000),
    queryParams(leaderboardQuery),
    async (c) => {
        const query = c.req.valid('query')
        const { page, limit } = query

        const { data, total, version, lastUpdated } = await getLeaderboard({
            search: query.search,
            regionCodes: query.region,
            roles: query.role,
            hasTeam: query.hasTeam,
            leagueIds: query.league,
            countryCodes: query.country,
            teamIds: query.team,
            women: query.women,
            version: query.version,
            limit,
            offset: pageOffset({ page, limit }),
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
