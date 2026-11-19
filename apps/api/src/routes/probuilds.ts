import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import { declaredQuery } from '../middleware/validate.ts'
import { getProbuilds, getProbuildDetail, getLatestPatch, getPatches } from '../services/probuilds.service.ts'

const PROBUILD_PARAMS = ['championId', 'playerSlug', 'rank', 'role', 'region', 'cursor', 'limit', 'patch'] as const

export const probuildsRoute = new Hono<{ Variables: { timelineFailed: boolean } }>()
    .get('/', cache(60, queryKey('probuilds', PROBUILD_PARAMS)), declaredQuery(PROBUILD_PARAMS), async (c) => {
        const championId = c.req.query('championId') ? Number(c.req.query('championId')) : undefined
        const playerSlug = c.req.query('playerSlug') || undefined
        const rank = c.req.query('rank') || undefined
        const role = c.req.query('role') || undefined
        const region = c.req.query('region') || undefined
        const cursor = c.req.query('cursor') || undefined
        const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') || '20')))

        const patchParam = c.req.query('patch')
        const patch = patchParam === 'all' ? undefined : patchParam || (await getLatestPatch()) || undefined

        const result = await getProbuilds({ championId, playerSlug, rank, role, region, patch, cursor, limit })
        return c.json(result)
    })
    .get(
        '/patches',
        cache(3600, () => 'probuilds:patches'),
        async (c) => {
            return c.json(await getPatches())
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
