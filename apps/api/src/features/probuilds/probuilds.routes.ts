import { Hono } from 'hono'
import { z } from 'zod'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import { lenientInt, optionalText } from '../../lib/query-params.ts'
import { getProbuilds, getProbuildDetail, getLatestPatch, getPatchesByLastPlayed } from './probuilds.service.ts'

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
    .get('/', cache(60, queryKey('probuilds', PROBUILD_PARAMS)), queryParams(probuildQuery), async (c) => {
        const { patch: patchParam, ...filters } = c.req.valid('query')
        const patch = patchParam === 'all' ? undefined : patchParam || (await getLatestPatch()) || undefined

        const result = await getProbuilds({ ...filters, patch })
        return c.json(result)
    })
    .get(
        '/patches',
        cache(3600, () => 'probuilds:patches'),
        async (c) => {
            return c.json(await getPatchesByLastPlayed())
        },
    )
    // A detail whose timeline could not be loaded is still served, but never stored: cached
    // for a week it would pin the page without its build order long after Mongo recovered.
    .get(
        '/:matchId',
        cache(
            3600,
            (c) => `match:${c.req.param('matchId')}`,
            604800,
            (_body, c) => !c.get('timelineFailed'),
        ),
        async (c) => {
            const matchId = c.req.param('matchId') as string
            const result = await getProbuildDetail(matchId)
            if (!result) return c.json({ error: 'Not found' }, 404)
            c.set('timelineFailed', result.timelineFailed)
            return c.json(result.detail)
        },
    )
