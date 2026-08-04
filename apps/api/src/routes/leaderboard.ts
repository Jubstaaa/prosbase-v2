import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getLeaderboard } from '../services/leaderboard.service.ts'
import { getPagination, paginatedResponse, parseArrayParam, parseStringArrayParam } from '../lib/utils.ts'

const leaderboard = new Hono()

leaderboard.get('/', cache(120, (c) => {
    const q = c.req.query()
    return `leaderboard:${q.region || 'all'}:${q.role || 'all'}:${q.hasTeam || 'all'}:${q.search || ''}:${q.page || '1'}:${q.limit || '50'}:${q.country || 'all'}:${q.team || 'all'}:${q.league || 'all'}:${q.version || 'cur'}`
}), async (c) => {
    const { page, limit, offset } = getPagination(c)

    const { data, total, version, lastUpdated } = await getLeaderboard({
        search: c.req.query('search'),
        regionCodes: parseStringArrayParam(c.req.query('region')),
        roles: parseStringArrayParam(c.req.query('role')),
        hasTeam: c.req.query('hasTeam'),
        leagueIds: parseArrayParam(c.req.query('league')),
        countryCodes: parseStringArrayParam(c.req.query('country')),
        teamIds: parseArrayParam(c.req.query('team')),
        version: c.req.query('version'),
        limit,
        offset,
    })

    const res = paginatedResponse(data, total, page, limit, {
        updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
        count: total,
        countLabel: 'pro accounts',
    })
    return c.json({ ...res, meta: { ...res.meta, version } })
})

export { leaderboard }
