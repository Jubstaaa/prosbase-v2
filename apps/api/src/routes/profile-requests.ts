import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { rateLimiter } from 'hono-rate-limiter'
import { createProfileRequest } from '../services/profile-request.service.ts'
import { profileRequestSchema } from '../lib/profile-request.ts'

export const profileRequestsRoute = new Hono()

profileRequestsRoute.post(
    '/',
    rateLimiter({
        windowMs: 60 * 60 * 1000,
        limit: 5,
        standardHeaders: 'draft-6',
        keyGenerator: (c) => c.req.header('cf-connecting-ip') ?? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown',
        message: { error: 'Too many requests. Please try again in an hour.' },
    }),
    zValidator('json', profileRequestSchema, (result, c) => {
        if (!result.success) return c.json({ error: 'Please check the form fields and try again.' }, 400)
    }),
    async (c) => {
        const created = await createProfileRequest(c.req.valid('json'))
        return c.json({ success: true, id: created.id }, 201)
    },
)
