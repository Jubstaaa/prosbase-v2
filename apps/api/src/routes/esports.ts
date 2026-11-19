import { Hono } from 'hono'
import { z } from 'zod'
import { cache, queryKey } from '../middleware/cache.ts'
import { pathParams } from '../middleware/validate.ts'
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

const esportsId = z.string().regex(ESPORTS_ID_PATTERN)
const esportsKey = queryKey('esports')

export const esportsRoute = new Hono()
    .get('/schedule', async (c) => {
        const schedule = await getEsportsSchedule()
        if (!schedule) {
            c.header('Cache-Control', 'no-store')
            return c.json({ error: 'Esports schedule is not available yet' }, 503)
        }
        edgeCache(c, 15)
        return c.json(schedule)
    })
    .get('/matches/:matchId', pathParams(z.object({ matchId: esportsId }), 'Invalid match id'), async (c) => {
        const match = await getEsportsMatch(c.req.valid('param').matchId)
        if (!match) {
            edgeCache(c, 300)
            return c.json({ error: 'Match not found' }, 404)
        }
        edgeCache(c, isMissingFinalFrames(match) ? 60 : EDGE_TTL_S[match.state])
        return c.json(match)
    })
    .get('/games/:gameId/timeline', pathParams(z.object({ gameId: esportsId }), 'Invalid game id'), async (c) => {
        const timeline = await getEsportsTimeline(c.req.valid('param').gameId)
        edgeCache(c, timeline.complete ? 24 * 3600 : 60)
        return c.json(timeline.points)
    })
    .get('/tournaments', cache(600, esportsKey), async (c) => {
        return c.json(await getEsportsTournaments())
    })
    .get(
        '/tournaments/:tournamentId/standings',
        pathParams(z.object({ tournamentId: esportsId }), 'Invalid tournament id'),
        cache(300, esportsKey),
        async (c) => {
            const standings = await getEsportsStandings(c.req.valid('param').tournamentId)
            if (!standings) return c.json({ error: 'Standings not found' }, 404)
            return c.json(standings)
        },
    )
