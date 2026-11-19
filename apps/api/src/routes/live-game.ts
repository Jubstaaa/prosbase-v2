import { Hono } from 'hono'
import type { Context } from 'hono'
import { cache } from '../middleware/cache.ts'
import { adminAuth } from '../middleware/auth.ts'
import { ipRateLimit } from '../middleware/rate-limit.ts'
import { queryParams } from '../middleware/validate.ts'
import { riotIdQuerySchema } from '../lib/riot-schemas.ts'
import { SUMMONER_NOT_FOUND, checkLiveGame, checkPlayerLiveGameBySlug } from '../services/live-game.service.ts'
import { getActiveProGames } from '../services/active-games.service.ts'
import { createLogger } from '../logger.ts'

const log = createLogger('live')

// Sits behind the cache so only requests that spend Riot quota count against the limit.
const liveLookupLimit = ipRateLimit('live-game', 30, 60_000)

// Built from the validated lookup, so every spelling of one Riot ID and region shares an entry.
function liveCheckKey(c: Context) {
    const { region, gameName, tagLine } = riotIdQuerySchema.parse(c.req.query())
    return `live:check:${region}:${gameName.toLowerCase()}:${tagLine.toLowerCase()}`
}

export const liveGameRoute = new Hono()
    // An empty list here is almost always the scan hitting its deadline rather than a genuinely
    // quiet ladder, and caching it made one slow scan show "no active games" for 30 seconds.
    .get(
        '/active',
        adminAuth,
        cache(
            30,
            () => 'live:active-games',
            0,
            (body) => body.trim() !== '[]',
        ),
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
            if (error instanceof Error && error.message === SUMMONER_NOT_FOUND) {
                return c.json({ active: false, gameLength: null })
            }
            // Must not be a 200: the desktop keeps spectating when a check fails, and it would
            // leave a live game if a Riot or database failure read as "game ended".
            log.error({ err: error, region, gameName, tagLine }, 'Status check failed')
            return c.json({ error: 'Failed to check game status' }, 502)
        }
    })
    .get('/check', queryParams(riotIdQuerySchema), cache(30, liveCheckKey), liveLookupLimit, async (c) => {
        const { region, gameName, tagLine } = c.req.valid('query')

        try {
            const game = await checkLiveGame(region, gameName, tagLine)
            return c.json(game)
        } catch (error) {
            if (error instanceof Error && error.message === SUMMONER_NOT_FOUND) {
                return c.json({ error: SUMMONER_NOT_FOUND }, 404)
            }
            log.error({ err: error, region, gameName, tagLine }, 'Check failed')
            return c.json({ error: 'Failed to check live game' }, 500)
        }
    })
    .get(
        '/player/:slug',
        cache(30, (c) => `live:player:${c.req.param('slug')}`),
        liveLookupLimit,
        async (c) => {
            const slug = c.req.param('slug')!
            const game = await checkPlayerLiveGameBySlug(slug)
            return c.json(game)
        },
    )
