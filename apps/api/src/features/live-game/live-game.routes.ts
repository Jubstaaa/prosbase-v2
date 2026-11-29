import type { Context } from 'hono'

import { Hono } from 'hono'

import { riotIdQuerySchema } from '../../domain/riot-schemas.ts'
import { failsAs, NotFoundError, UpstreamError } from '../../lib/errors.ts'
import { adminAuth } from '../../middleware/auth.ts'
import { cache } from '../../middleware/cache.ts'
import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { queryParams } from '../../middleware/validate.ts'
import { getActiveProGames } from './active-games.service.ts'
import {
    checkLiveGame,
    checkPlayerLiveGameBySlug,
} from './live-game.service.ts'

const liveLookupLimit = ipRateLimit('live-game', 30, 60_000)

function liveCheckKey(c: Context) {
    const { gameName, region, tagLine } = riotIdQuerySchema.parse(c.req.query())
    return `live:check:${region}:${gameName.toLowerCase()}:${tagLine.toLowerCase()}`
}

export const liveGameRoutes = new Hono()

    .get(
        '/active',
        adminAuth,
        cache({
            edgeTtl: 0,
            key: () => 'live:active-games',
            shouldCache: body => body.trim() !== '[]',
            ttl: 30,
        }),
        async c => {
            const games = await getActiveProGames()
            return c.json(games)
        }
    )
    .get('/status', adminAuth, queryParams(riotIdQuerySchema), async c => {
        const { gameName, region, tagLine } = c.req.valid('query')

        try {
            const game = await checkLiveGame(region, gameName, tagLine)
            return c.json({
                active: !!game,
                gameLength: game?.gameLength ?? null,
            })
        } catch (error) {
            if (error instanceof NotFoundError)
                return c.json({ active: false, gameLength: null })

            throw new UpstreamError('Failed to check game status', {
                cause: error,
                context: {
                    ...(error instanceof UpstreamError ? error.context : {}),
                    gameName,
                    region,
                    tagLine,
                },

                log: error instanceof UpstreamError ? error.logLevel : 'error',
                logMessage: 'Status check failed',
            })
        }
    })
    .get(
        '/check',
        queryParams(riotIdQuerySchema),
        cache({ key: liveCheckKey, ttl: 30 }),
        liveLookupLimit,
        async c => {
            const { gameName, region, tagLine } = c.req.valid('query')

            const game = await checkLiveGame(region, gameName, tagLine).catch(
                failsAs('Failed to check live game', {
                    context: { gameName, region, tagLine },
                    logMessage: 'Check failed',
                })
            )
            return c.json(game)
        }
    )
    .get(
        '/player/:slug',
        cache({ key: c => `live:player:${c.req.param('slug')}`, ttl: 30 }),
        liveLookupLimit,
        async c => {
            const slug = c.req.param('slug')
            const game = await checkPlayerLiveGameBySlug(slug)
            return c.json(game)
        }
    )
