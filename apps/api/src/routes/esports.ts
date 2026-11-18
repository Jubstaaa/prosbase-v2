import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
import {
    ESPORTS_ID_PATTERN,
    getEsportsMatch,
    getEsportsSchedule,
    getEsportsStandings,
    getEsportsTimeline,
    getEsportsTournaments,
    isMissingFinalFrames,
} from '../services/esports.service.ts'

import type { Context } from 'hono'

// Live data changes every few seconds while a finished series never does, so the edge TTL
// follows the match state instead of one fixed value.
const EDGE_TTL_S = { inProgress: 10, unstarted: 60, completed: 3600 }

function edgeCache(c: Context, seconds: number) {
    c.header('Cache-Control', `public, max-age=${Math.min(seconds, 60)}, s-maxage=${seconds}`)
}

export const esportsRoute = new Hono()
const esportsKey = queryKey('esports')

esportsRoute.get('/schedule', async (c) => {
    const schedule = await getEsportsSchedule()
    if (!schedule) {
        c.header('Cache-Control', 'no-store')
        return c.json({ error: 'Esports schedule is not available yet' }, 503)
    }
    edgeCache(c, 15)
    return c.json(schedule)
})

esportsRoute.get('/matches/:matchId', async (c) => {
    const matchId = c.req.param('matchId')
    if (!ESPORTS_ID_PATTERN.test(matchId)) return c.json({ error: 'Invalid match id' }, 400)

    const match = await getEsportsMatch(matchId)
    if (!match) {
        edgeCache(c, 300)
        return c.json({ error: 'Match not found' }, 404)
    }
    edgeCache(c, isMissingFinalFrames(match) ? 60 : EDGE_TTL_S[match.state])
    return c.json(match)
})

esportsRoute.get('/games/:gameId/timeline', async (c) => {
    const gameId = c.req.param('gameId')
    if (!ESPORTS_ID_PATTERN.test(gameId)) return c.json({ error: 'Invalid game id' }, 400)

    const timeline = await getEsportsTimeline(gameId)
    edgeCache(c, timeline.complete ? 24 * 3600 : 60)
    return c.json(timeline.points)
})

esportsRoute.get('/tournaments', cache(600, esportsKey), async (c) => {
    return c.json(await getEsportsTournaments())
})

esportsRoute.get('/tournaments/:tournamentId/standings', cache(300, esportsKey), async (c) => {
    const tournamentId = c.req.param('tournamentId') ?? ''
    if (!ESPORTS_ID_PATTERN.test(tournamentId)) return c.json({ error: 'Invalid tournament id' }, 400)

    const standings = await getEsportsStandings(tournamentId)
    if (!standings) return c.json({ error: 'Standings not found' }, 404)
    return c.json(standings)
})
