import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { checkLiveGame, checkPlayerLiveGameBySlug } from '../services/live-game.service.ts'
import { getActiveProGames } from '../services/active-games.service.ts'

export const liveGameRoute = new Hono()

liveGameRoute.get('/active', cache(30, (c) => `live:active-games:${c.req.query('region') || 'euw1'}`), async (c) => {
    const region = c.req.query('region')
    const games = await getActiveProGames(region)
    return c.json(games)
})

liveGameRoute.get('/check', cache(30, (c) => {
    const q = c.req.query()
    return `live:check:${q.region || 'euw1'}:${q.gameName}:${q.tagLine}`
}), async (c) => {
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
        const message = error instanceof Error ? error.message : 'Unknown error'
        if (message === 'Summoner not found') {
            return c.json({ error: message }, 404)
        }
        return c.json({ error: 'Failed to check live game' }, 500)
    }
})

liveGameRoute.get('/player/:slug', cache(30, (c) => `live:player:${c.req.param('slug')}`), async (c) => {
    const slug = c.req.param('slug')!
    const game = await checkPlayerLiveGameBySlug(slug)
    return c.json(game)
})
