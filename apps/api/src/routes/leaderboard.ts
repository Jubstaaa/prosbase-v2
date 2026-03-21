import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getLeaderboard } from '../services/leaderboard.service.ts'
import { parseArrayParam, getPagination } from '../lib/utils.ts'

const leaderboard = new Hono()

leaderboard.get('/', cache(60), async (c) => {
    const { limit, offset } = getPagination(c)

    const data = await getLeaderboard({
        regionIds: parseArrayParam(c.req.query('summoner_region_id')),
        roleType: c.req.query('role_type'),
        hasTeam: c.req.query('has_team'),
        leagueIds: parseArrayParam(c.req.query('league_id')),
        countryIds: parseArrayParam(c.req.query('country_id')),
        teamId: c.req.query('team_id') ? Number(c.req.query('team_id')) : undefined,
        limit,
        offset,
    })

    return c.json(data)
})

export { leaderboard }
