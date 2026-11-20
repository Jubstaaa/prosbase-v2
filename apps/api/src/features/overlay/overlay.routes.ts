import { Hono } from 'hono'
import { z } from 'zod'
import { env } from '../../env.ts'
import { redis } from '../../redis.ts'
import { adminAuth, matchesSecret } from '../../middleware/auth.ts'
import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { jsonBody, queryParams } from '../../middleware/validate.ts'
import { UnauthorizedError, UnavailableError } from '../../lib/errors.ts'
import { overlayStateSchema } from './overlay-schema.ts'

import type { Context, Next } from 'hono'

const STATE_KEY = 'overlay:state'
const STATE_TTL = 7200
const OVERLAY_KEY = env.OVERLAY_KEY

const overlayKeyQuery = z.object({ key: z.string().optional() })

function isOverlayKey(key: string | undefined): boolean {
    return !!OVERLAY_KEY && key !== undefined && matchesSecret(key, OVERLAY_KEY)
}

function overlayKeyAuth(c: Context, next: Next) {
    if (!OVERLAY_KEY) throw new UnavailableError('Overlay not configured', { log: false })
    if (!isOverlayKey(c.req.query('key') || c.req.header('X-Overlay-Key'))) throw new UnauthorizedError('Invalid overlay key')
    return next()
}

export const overlayRoutes = new Hono()
    .get('/verify', ipRateLimit('overlay-verify', 10, 60_000, { failClosed: true }), queryParams(overlayKeyQuery), (c) => {
        c.header('Cache-Control', 'no-store')
        return c.json({ valid: isOverlayKey(c.req.valid('query').key) })
    })
    .get('/state', overlayKeyAuth, queryParams(overlayKeyQuery), async (c) => {
        c.header('Cache-Control', 'no-store')
        const raw = await redis.get(STATE_KEY)
        if (!raw) return c.json({ mode: 'idle' })
        return c.json(JSON.parse(raw))
    })
    .post('/state', adminAuth, jsonBody(overlayStateSchema), async (c) => {
        await redis.set(STATE_KEY, JSON.stringify(c.req.valid('json')), 'EX', STATE_TTL)
        return c.json({ success: true })
    })
