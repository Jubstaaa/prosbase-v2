import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getProbuilds, getProbuildDetail, getCurrentPatch, getPatches } from '../services/probuilds.service.ts'

export const probuildsRoute = new Hono()

probuildsRoute.get('/', cache(60, (c) => {
    const q = c.req.query()
    return `probuilds:${q.patch || 'cur'}:${q.championId || 'all'}:${q.playerSlug || 'all'}:${q.rank || 'all'}:${q.role || 'all'}:${q.region || 'all'}:${q.cursor || 'first'}:${q.limit || '20'}`
}), async (c) => {
    const championId = c.req.query('championId') ? Number(c.req.query('championId')) : undefined
    const playerSlug = c.req.query('playerSlug') || undefined
    const rank = c.req.query('rank') || undefined
    const role = c.req.query('role') || undefined
    const region = c.req.query('region') || undefined
    const cursor = c.req.query('cursor') || undefined
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') || '20')))

    const patchParam = c.req.query('patch')
    const patch = patchParam === 'all' ? undefined : (patchParam || (await getCurrentPatch()) || undefined)

    const result = await getProbuilds({ championId, playerSlug, rank, role, region, patch, cursor, limit })
    return c.json(result)
})

probuildsRoute.get('/patches', cache(3600, () => 'probuilds:patches'), async (c) => {
    return c.json(await getPatches())
})

probuildsRoute.get('/:matchId', cache(3600, (c) => `match:${c.req.param('matchId')}`, 604800), async (c) => {
    const matchId = c.req.param('matchId') as string
    const data = await getProbuildDetail(matchId)
    if (!data) return c.json({ error: 'Not found' }, 404)
    return c.json(data)
})
