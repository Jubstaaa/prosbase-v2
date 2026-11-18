import { Hono } from 'hono'
import { redis } from '../redis.ts'
import { adminAuth } from '../middleware/auth.ts'
import { ipRateLimit } from '../middleware/rate-limit.ts'

import type { Context, Next } from 'hono'

const STATE_KEY = 'overlay:state'
const STATE_TTL = 7200
const OVERLAY_KEY = process.env.OVERLAY_KEY

function overlayKeyAuth(c: Context, next: Next) {
    if (!OVERLAY_KEY) return c.json({ error: 'Overlay not configured' }, 503)
    const key = c.req.query('key') || c.req.header('X-Overlay-Key')
    if (key !== OVERLAY_KEY) return c.json({ error: 'Invalid overlay key' }, 401)
    return next()
}

export const overlayRoute = new Hono()

overlayRoute.get('/verify', ipRateLimit(10, 60_000), (c) => {
    c.header('Cache-Control', 'no-store')
    if (!OVERLAY_KEY) return c.json({ valid: false })
    return c.json({ valid: c.req.query('key') === OVERLAY_KEY })
})

overlayRoute.get('/state', overlayKeyAuth, async (c) => {
    c.header('Cache-Control', 'no-store')
    const raw = await redis.get(STATE_KEY)
    if (!raw) return c.json({ mode: 'idle' })
    return c.json(JSON.parse(raw))
})

overlayRoute.post('/state', adminAuth, async (c) => {
    const body = await c.req.json()
    await redis.set(STATE_KEY, JSON.stringify(body), 'EX', STATE_TTL)
    return c.json({ success: true })
})
