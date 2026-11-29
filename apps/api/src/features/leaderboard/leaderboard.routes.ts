import type { LeaderboardResponse } from '@prosbase/shared/player'

import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import { Hono } from 'hono'
import { z } from 'zod'

import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import {
    flag,
    idList,
    optionalText,
    paginationQuery,
    textList,
} from '../../lib/query-params.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getLeaderboard } from './leaderboard.service.ts'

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
    country: textList,
    hasTeam: z
        .string()
        .pipe(z.enum(['true', 'false']))
        .transform(value => value === 'true')
        .optional()
        .catch(undefined),
    league: idList,
    region: textList,
    role: textList,
    search: optionalText,
    team: idList,
    version: optionalText,
    women: flag,
})

export const leaderboardRoutes = new Hono().get(
    '/',
    cache({
        key: queryKey(
            SHARED_REDIS_KEYS.leaderboardCachePrefix,
            LEADERBOARD_PARAMS
        ),
        ttl: 120,
    }),
    ipRateLimit('leaderboard', 60, 60_000),
    queryParams(leaderboardQuery),
    async c => {
        const query = c.req.valid('query')
        const { limit, page } = query

        const { data, lastUpdated, total, version } = await getLeaderboard({
            countryCodes: query.country,
            hasTeam: query.hasTeam,
            leagueIds: query.league,
            limit,
            offset: pageOffset({ limit, page }),
            regionCodes: query.region,
            roles: query.role,
            search: query.search,
            teamIds: query.team,
            version: query.version,
            women: query.women,
        })

        const res = paginatedResponse({
            data,
            freshness: {
                count: total,
                countLabel: 'pro accounts',
                updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
            },
            limit,
            page,
            total,
        })
        const body: LeaderboardResponse = {
            ...res,
            meta: { ...res.meta, version },
        }
        return c.json(body)
    }
)
