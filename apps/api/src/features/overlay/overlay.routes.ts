import type { OverlayState } from '@prosbase/shared/esports'
import type { Context, Next } from 'hono'

import { readValidJson } from '@prosbase/lolesports'
import { overlayStateSchema } from '@prosbase/shared/overlay-schema'
import { Hono } from 'hono'
import { z } from 'zod'

import { env } from '@/env.ts'
import { UnauthorizedError, UnavailableError } from '@/lib/errors.ts'
import { adminAuth, matchesSecret } from '@/middleware/auth.ts'
import { ipRateLimit } from '@/middleware/rate-limit.ts'
import { jsonBody, queryParams } from '@/middleware/validate.ts'
import { redis } from '@/redis.ts'

const STATE_KEY = 'overlay:state'
const STATE_TTL = 7200
const OVERLAY_KEY = env.OVERLAY_KEY

const overlayKeyQuery = z.object({ key: z.string().optional() })

function isOverlayKey(key: string | undefined): boolean {
    return !!OVERLAY_KEY && key !== undefined && matchesSecret(key, OVERLAY_KEY)
}

function overlayKeyAuth(c: Context, next: Next) {
    if (!OVERLAY_KEY)
        throw new UnavailableError('Overlay not configured', { log: false })
    if (!isOverlayKey(c.req.query('key') || c.req.header('X-Overlay-Key')))
        throw new UnauthorizedError('Invalid overlay key')
    return next()
}

export const overlayRoutes = new Hono()
    .get(
        '/verify',
        ipRateLimit('overlay-verify', 10, 60_000, { failClosed: true }),
        queryParams(overlayKeyQuery),
        c => {
            c.header('Cache-Control', 'no-store')
            return c.json({ valid: isOverlayKey(c.req.valid('query').key) })
        }
    )
    .get(
        '/state',
        ipRateLimit('overlay-state-failures', 10, 60_000, {
            failClosed: true,
            failedOnly: true,
        }),
        overlayKeyAuth,
        queryParams(overlayKeyQuery),
        async c => {
            c.header('Cache-Control', 'no-store')
            const state: OverlayState = (await readValidJson(
                redis,
                STATE_KEY,
                overlayStateSchema
            )) ?? { mode: 'idle' }
            return c.json(state)
        }
    )
    .post('/state', adminAuth, jsonBody(overlayStateSchema), async c => {
        await redis.set(
            STATE_KEY,
            JSON.stringify(c.req.valid('json')),
            'EX',
            STATE_TTL
        )
        return c.json({ success: true })
    })
