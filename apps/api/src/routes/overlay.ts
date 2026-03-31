import { Hono } from 'hono'
import { redis } from '../redis.ts'
import { adminAuth } from '../middleware/auth.ts'

const REDIS_KEY = 'overlay:state'
const REDIS_TTL = 300

export const overlayRoute = new Hono()

overlayRoute.get('/state', async (c) => {
    const raw = await redis.get(REDIS_KEY)
    if (!raw) return c.json({ mode: 'idle' })
    return c.json(JSON.parse(raw))
})

overlayRoute.post('/state', adminAuth, async (c) => {
    const body = await c.req.json()
    await redis.set(REDIS_KEY, JSON.stringify(body), 'EX', REDIS_TTL)
    return c.json({ success: true })
})
