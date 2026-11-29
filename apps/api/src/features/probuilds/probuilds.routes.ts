import { Hono } from 'hono'
import { z } from 'zod'

import { getLatestPatch } from '../../domain/patches.ts'
import { lenientInt, optionalText } from '../../lib/query-params.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import {
    getPatchesByLastPlayed,
    getProbuildDetail,
    getProbuilds,
} from './probuilds.service.ts'

const PROBUILD_PARAMS = [
    'championId',
    'playerSlug',
    'rank',
    'role',
    'region',
    'cursor',
    'limit',
    'patch',
] as const

const probuildQuery = z.object({
    championId: z.coerce.number().int().positive().optional().catch(undefined),
    cursor: optionalText,
    limit: lenientInt(20, 200),
    patch: optionalText,
    playerSlug: optionalText,
    rank: optionalText,
    region: optionalText,
    role: optionalText,
})

export const probuildsRoutes = new Hono<{
    Variables: { timelineFailed: boolean }
}>()
    .get(
        '/',
        cache({ key: queryKey('probuilds', PROBUILD_PARAMS), ttl: 60 }),
        queryParams(probuildQuery),
        async c => {
            const { patch: patchParam, ...filters } = c.req.valid('query')
            const patch =
                patchParam === 'all'
                    ? undefined
                    : patchParam || (await getLatestPatch()) || undefined

            const result = await getProbuilds({ ...filters, patch })
            return c.json(result)
        }
    )
    .get(
        '/patches',
        cache({ key: () => 'probuilds:patches', ttl: 3600 }),
        async c => {
            return c.json(await getPatchesByLastPlayed())
        }
    )

    .get(
        '/:matchId',
        cache({
            edgeTtl: 604800,
            key: c => `match:${c.req.param('matchId')}`,
            shouldCache: (_body, c) => !c.get('timelineFailed'),
            ttl: 3600,
        }),
        async c => {
            const result = await getProbuildDetail(c.req.param('matchId') ?? '')
            c.set('timelineFailed', result.timelineFailed)
            return c.json(result.detail)
        }
    )
