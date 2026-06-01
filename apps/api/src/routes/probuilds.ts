import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getProbuilds, getProbuildDetail, getCurrentPatch, getPatches } from '../services/probuilds.service.ts'
import { paginatedResponse } from '../lib/utils.ts'

export const probuildsRoute = new Hono()

probuildsRoute.get('/', cache(60, (c) => {
    const q = c.req.query()
    return `probuilds:${q.patch || 'cur'}:${q.championId || 'all'}:${q.playerSlug || 'all'}:${q.role || 'all'}:${q.region || 'all'}:${q.page || '1'}:${q.limit || '20'}`
}), async (c) => {
    const championId = c.req.query('championId') ? Number(c.req.query('championId')) : undefined
    const playerSlug = c.req.query('playerSlug') || undefined
    const role = c.req.query('role') || undefined
    const region = c.req.query('region') || undefined
    const page = Math.max(1, Number(c.req.query('page') || '1'))
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') || '20')))

    const patchParam = c.req.query('patch')
    const patch = patchParam === 'all' ? undefined : (patchParam || (await getCurrentPatch()) || undefined)

    const { data, total } = await getProbuilds({ championId, playerSlug, role, region, patch, page, limit })
    return c.json(paginatedResponse(data, total, page, limit))
})

probuildsRoute.get('/patches', cache(3600, () => 'probuilds:patches'), async (c) => {
    return c.json(await getPatches())
})

probuildsRoute.get('/:matchId', cache(3600, (c) => `match:${c.req.param('matchId')}`), async (c) => {
    const matchId = c.req.param('matchId') as string
    const data = await getProbuildDetail(matchId)
    if (!data) return c.json({ error: 'Not found' }, 404)
    return c.json(data)
})
