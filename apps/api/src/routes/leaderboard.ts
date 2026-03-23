import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getLeaderboard } from '../services/leaderboard.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const leaderboard = new Hono()

leaderboard.get('/', cache(120, (c) => {
    const q = c.req.query()
    return `leaderboard:${q.region || 'all'}:${q.role || 'all'}:${q.hasTeam || 'all'}:${q.search || ''}:${q.page || '1'}:${q.limit || '50'}`
}), async (c) => {
    const { page, limit, offset } = getPagination(c)

    const { data, total } = await getLeaderboard({
        search: c.req.query('search'),
        region: c.req.query('region'),
        role: c.req.query('role'),
        hasTeam: c.req.query('hasTeam'),
        league: c.req.query('league'),
        countryCodes: c.req.query('country')?.split(',').filter(Boolean) ?? [],
        teamId: c.req.query('team') ? Number(c.req.query('team')) : undefined,
        limit,
        offset,
    })

    return c.json(paginatedResponse(data, total, page, limit))
})

export { leaderboard }
