import { Hono } from 'hono'
import { z } from 'zod'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { lenientInt, optionalText } from '../../lib/query-params.ts'
import { getProbuilds, getProbuildDetail, getPatchesByLastPlayed } from './probuilds.service.ts'
import { getLatestPatch } from '../../lib/patches.ts'

const PROBUILD_PARAMS = ['championId', 'playerSlug', 'rank', 'role', 'region', 'cursor', 'limit', 'patch'] as const

const probuildQuery = z.object({
    championId: z.coerce.number().int().positive().optional().catch(undefined),
    playerSlug: optionalText,
    rank: optionalText,
    role: optionalText,
    region: optionalText,
    cursor: optionalText,
    limit: lenientInt(20, 200),
    patch: optionalText,
})

export const probuildsRoutes = new Hono<{ Variables: { timelineFailed: boolean } }>()
    .get('/', cache({ ttl: 60, key: queryKey('probuilds', PROBUILD_PARAMS) }), queryParams(probuildQuery), async (c) => {
        const { patch: patchParam, ...filters } = c.req.valid('query')
        const patch = patchParam === 'all' ? undefined : patchParam || (await getLatestPatch()) || undefined

        const result = await getProbuilds({ ...filters, patch })
        return c.json(result)
    })
    .get('/patches', cache({ ttl: 3600, key: () => 'probuilds:patches' }), async (c) => {
        return c.json(await getPatchesByLastPlayed())
    })
    // A detail whose timeline could not be loaded is still served, but never stored: cached
    // for a week it would pin the page without its build order long after Mongo recovered.
    .get(
        '/:matchId',
        cache({
            ttl: 3600,
            key: (c) => `match:${c.req.param('matchId')}`,
            edgeTtl: 604800,
            shouldCache: (_body, c) => !c.get('timelineFailed'),
        }),
        async (c) => {
            const result = await getProbuildDetail(c.req.param('matchId') as string)
            c.set('timelineFailed', result.timelineFailed)
            return c.json(result.detail)
        },
    )
