import { Hono } from 'hono'
import { getLiveGames } from '../services/live-game.service.ts'

export const liveGameRoute = new Hono()

liveGameRoute.get('/', async (c) => {
    const data = await getLiveGames()
    return c.json(data)
})
