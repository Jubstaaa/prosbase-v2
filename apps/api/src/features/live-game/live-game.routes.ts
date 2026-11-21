import { Hono } from 'hono'
import type { Context } from 'hono'
import { cache } from '../../middleware/cache.ts'
import { adminAuth } from '../../middleware/auth.ts'
import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { queryParams } from '../../middleware/validate.ts'
import { riotIdQuerySchema } from '../../lib/riot-schemas.ts'
import { checkLiveGame, checkPlayerLiveGameBySlug } from './live-game.service.ts'
import { getActiveProGames } from './active-games.service.ts'
import { NotFoundError, UpstreamError, failsAs } from '../../lib/errors.ts'

// Sits behind the cache so only requests that spend Riot quota count against the limit.
const liveLookupLimit = ipRateLimit('live-game', 30, 60_000)

// Built from the validated lookup, so every spelling of one Riot ID and region shares an entry.
function liveCheckKey(c: Context) {
    const { region, gameName, tagLine } = riotIdQuerySchema.parse(c.req.query())
    return `live:check:${region}:${gameName.toLowerCase()}:${tagLine.toLowerCase()}`
}

export const liveGameRoutes = new Hono()
    // An empty list here is almost always the scan hitting its deadline rather than a genuinely
    // quiet ladder, and caching it made one slow scan show "no active games" for 30 seconds.
    .get(
        '/active',
        adminAuth,
        cache({ ttl: 30, key: () => 'live:active-games', edgeTtl: 0, shouldCache: (body) => body.trim() !== '[]' }),
        async (c) => {
            const games = await getActiveProGames()
            return c.json(games)
        },
    )
    .get('/status', adminAuth, queryParams(riotIdQuerySchema), async (c) => {
        const { region, gameName, tagLine } = c.req.valid('query')

        try {
            const game = await checkLiveGame(region, gameName, tagLine)
            return c.json({ active: !!game, gameLength: game?.gameLength ?? null })
        } catch (error) {
            if (error instanceof NotFoundError) return c.json({ active: false, gameLength: null })
            // Must not be a 200: the desktop keeps spectating when a check fails, and it would
            // leave a live game if a Riot or database failure read as "game ended".
            throw new UpstreamError('Failed to check game status', {
                cause: error,
                context: { ...(error instanceof UpstreamError ? error.context : {}), region, gameName, tagLine },
                logMessage: 'Status check failed',
                // A Riot failure keeps the level it was raised at (an outage warns, a response
                // we cannot read is an error); anything else (the database) is a fault here.
                log: error instanceof UpstreamError ? error.logLevel : 'error',
            })
        }
    })
    .get('/check', queryParams(riotIdQuerySchema), cache({ ttl: 30, key: liveCheckKey }), liveLookupLimit, async (c) => {
        const { region, gameName, tagLine } = c.req.valid('query')

        const game = await checkLiveGame(region, gameName, tagLine).catch(
            failsAs('Failed to check live game', { context: { region, gameName, tagLine }, logMessage: 'Check failed' }),
        )
        return c.json(game)
    })
    .get('/player/:slug', cache({ ttl: 30, key: (c) => `live:player:${c.req.param('slug')}` }), liveLookupLimit, async (c) => {
        const slug = c.req.param('slug')
        const game = await checkPlayerLiveGameBySlug(slug)
        return c.json(game)
    })
