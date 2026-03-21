import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getProbuilds, getProbuildDetail } from '../services/probuilds.service.ts'

export const probuildsRoute = new Hono()

probuildsRoute.get('/', cache(30), async (c) => {
    const championId = c.req.query('champion') ? Number(c.req.query('champion')) : undefined
    const role = c.req.query('role') || undefined
    const region = c.req.query('region') || undefined
    const page = Number(c.req.query('page') || '1')
    const limit = Number(c.req.query('limit') || '20')

    const data = await getProbuilds({ championId, role, region, page, limit })
    return c.json(data)
})

probuildsRoute.get('/:matchId/:summonerId', cache(120), async (c) => {
    const matchId = c.req.param('matchId') as string
    const summonerId = Number(c.req.param('summonerId'))

    const data = await getProbuildDetail(matchId, summonerId)
    if (!data) return c.json({ error: 'Not found' }, 404)
    return c.json(data)
})
