import { Hono } from 'hono'
import { checkLiveGame, checkPlayerLiveGameBySlug } from '../services/live-game.service.ts'

export const liveGameRoute = new Hono()

liveGameRoute.get('/check', async (c) => {
    const gameName = c.req.query('gameName')
    const tagLine = c.req.query('tagLine')
    const region = c.req.query('region') ?? 'euw1'

    if (!gameName || !tagLine) {
        return c.json({ error: 'gameName and tagLine are required' }, 400)
    }

    const game = await checkLiveGame(region, gameName, tagLine)
    return c.json(game)
})

liveGameRoute.get('/player/:slug', async (c) => {
    const slug = c.req.param('slug')
    const game = await checkPlayerLiveGameBySlug(slug)
    return c.json(game)
})
