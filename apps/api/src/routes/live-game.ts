import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { adminAuth } from '../middleware/auth.ts'
import { ipRateLimit } from '../middleware/rate-limit.ts'
import { SUMMONER_NOT_FOUND, checkLiveGame, checkPlayerLiveGameBySlug } from '../services/live-game.service.ts'
import { getActiveProGames } from '../services/active-games.service.ts'

export const liveGameRoute = new Hono()

// Sits behind the cache so only requests that spend Riot quota count against the limit.
const liveLookupLimit = ipRateLimit(30, 60_000)

// An empty list here is almost always the scan hitting its deadline rather than a genuinely
// quiet ladder, and caching it made one slow scan show "no active games" for 30 seconds.
liveGameRoute.get('/active', adminAuth, cache(30, () => 'live:active-games', undefined, (body) => body.trim() !== '[]'), async (c) => {
    const games = await getActiveProGames()
    return c.json(games)
})

liveGameRoute.get('/status', adminAuth, async (c) => {
    const gameName = c.req.query('gameName')
    const tagLine = c.req.query('tagLine')
    const region = c.req.query('region') ?? 'EUW'

    if (!gameName || !tagLine) {
        return c.json({ error: 'gameName and tagLine are required' }, 400)
    }

    try {
        const game = await checkLiveGame(region, gameName, tagLine)
        return c.json({ active: !!game, gameLength: game?.gameLength ?? null })
    } catch {
        return c.json({ active: false, gameLength: null })
    }
})

liveGameRoute.get('/check', cache(30, (c) => {
    const q = c.req.query()
    return `live:check:${q.region || 'euw1'}:${q.gameName}:${q.tagLine}`
}), liveLookupLimit, async (c) => {
    const gameName = c.req.query('gameName')
    const tagLine = c.req.query('tagLine')
    const region = c.req.query('region') ?? 'euw1'

    if (!gameName || !tagLine) {
        return c.json({ error: 'gameName and tagLine are required' }, 400)
    }

    try {
        const game = await checkLiveGame(region, gameName, tagLine)
        return c.json(game)
    } catch (error) {
        if (error instanceof Error && error.message === SUMMONER_NOT_FOUND) {
            return c.json({ error: SUMMONER_NOT_FOUND }, 404)
        }
        console.error('[Live] Check failed:', error)
        return c.json({ error: 'Failed to check live game' }, 500)
    }
})

liveGameRoute.get('/player/:slug', cache(30, (c) => `live:player:${c.req.param('slug')}`), liveLookupLimit, async (c) => {
    const slug = c.req.param('slug')!
    const game = await checkPlayerLiveGameBySlug(slug)
    return c.json(game)
})
