import { Hono } from 'hono'
import { redis } from '../redis.ts'
import { adminAuth } from '../middleware/auth.ts'

const STATE_KEY = 'overlay:state'
const STATE_TTL = 300
const OVERLAY_KEY = process.env.OVERLAY_KEY || 'prosbase-overlay-2024'

export const overlayRoute = new Hono()

overlayRoute.get('/verify', (c) => {
    const key = c.req.query('key')
    return c.json({ valid: key === OVERLAY_KEY })
})

overlayRoute.get('/state', async (c) => {
    const raw = await redis.get(STATE_KEY)
    if (!raw) return c.json({ mode: 'idle' })
    return c.json(JSON.parse(raw))
})

overlayRoute.post('/state', adminAuth, async (c) => {
    const body = await c.req.json()
    await redis.set(STATE_KEY, JSON.stringify(body), 'EX', STATE_TTL)
    return c.json({ success: true })
})
