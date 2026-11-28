import type { Context } from 'hono'

import { Hono } from 'hono'
import { z } from 'zod'

import { NotFoundError, UnavailableError } from '../../lib/errors.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { pathParams } from '../../middleware/validate.ts'
import {
    ESPORTS_ID_PATTERN,
    findEsportsMatch,
    findEsportsSchedule,
    getEsportsStandings,
    getEsportsTimeline,
    getEsportsTournaments,
    isMissingFinalFrames,
} from './esports.service.ts'

const EDGE_TTL_S = { completed: 3600, inProgress: 10, unstarted: 60 }

function edgeCache(c: Context, seconds: number) {
    c.header(
        'Cache-Control',
        `public, max-age=${Math.min(seconds, 60)}, s-maxage=${seconds}`
    )
}

const esportsId = z.string().regex(ESPORTS_ID_PATTERN)
const esportsKey = queryKey('esports')

export const esportsRoutes = new Hono()
    .get('/schedule', async c => {
        const schedule = await findEsportsSchedule()
        if (!schedule) {
            c.header('Cache-Control', 'no-store')

            throw new UnavailableError(
                'Esports schedule is not available yet',
                { log: false }
            )
        }
        edgeCache(c, 15)
        return c.json(schedule)
    })
    .get(
        '/matches/:matchId',
        pathParams(z.object({ matchId: esportsId }), 'Invalid match id'),
        async c => {
            const match = await findEsportsMatch(c.req.valid('param').matchId)
            if (!match) {
                edgeCache(c, 300)
                throw new NotFoundError('Match not found')
            }
            edgeCache(
                c,
                isMissingFinalFrames(match) ? 60 : EDGE_TTL_S[match.state]
            )
            return c.json(match)
        }
    )
    .get(
        '/games/:gameId/timeline',
        pathParams(z.object({ gameId: esportsId }), 'Invalid game id'),
        async c => {
            const timeline = await getEsportsTimeline(
                c.req.valid('param').gameId
            )
            edgeCache(c, timeline.complete ? 24 * 3600 : 60)
            return c.json(timeline.points)
        }
    )
    .get('/tournaments', cache({ key: esportsKey, ttl: 600 }), async c => {
        return c.json(await getEsportsTournaments())
    })
    .get(
        '/tournaments/:tournamentId/standings',
        pathParams(
            z.object({ tournamentId: esportsId }),
            'Invalid tournament id'
        ),
        cache({ key: esportsKey, ttl: 300 }),
        async c => {
            return c.json(
                await getEsportsStandings(c.req.valid('param').tournamentId)
            )
        }
    )
