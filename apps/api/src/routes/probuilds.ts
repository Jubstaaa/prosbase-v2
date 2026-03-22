import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getProbuilds, getProbuildDetail } from '../services/probuilds.service.ts'
import { paginatedResponse } from '../lib/utils.ts'

export const probuildsRoute = new Hono()

probuildsRoute.get('/', cache(30), async (c) => {
    const championId = c.req.query('championId') ? Number(c.req.query('championId')) : undefined
    const role = c.req.query('role') || undefined
    const region = c.req.query('region') || undefined
    const page = Math.max(1, Number(c.req.query('page') || '1'))
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit') || '20')))

    const { data, total } = await getProbuilds({ championId, role, region, page, limit })
    return c.json(paginatedResponse(data, total, page, limit))
})

probuildsRoute.get('/:matchId/:summonerId', cache(120), async (c) => {
    const matchId = c.req.param('matchId') as string
    const summonerId = Number(c.req.param('summonerId'))

    const data = await getProbuildDetail(matchId, summonerId)
    if (!data) return c.json({ error: 'Not found' }, 404)
    return c.json(data)
})
