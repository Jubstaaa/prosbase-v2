import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { ipRateLimit } from '../middleware/rate-limit.ts'
import { createProfileRequest } from '../services/profile-request.service.ts'
import { profileRequestSchema } from '../lib/profile-request.ts'

export const profileRequestsRoute = new Hono()

profileRequestsRoute.post(
    '/',
    ipRateLimit('profile-requests', 5, 60 * 60 * 1000, { message: 'Too many requests. Please try again in an hour.' }),
    zValidator('json', profileRequestSchema, (result, c) => {
        if (!result.success) return c.json({ error: 'Please check the form fields and try again.' }, 400)
    }),
    async (c) => {
        const created = await createProfileRequest(c.req.valid('json'))
        return c.json({ success: true, id: created.id }, 201)
    },
)
