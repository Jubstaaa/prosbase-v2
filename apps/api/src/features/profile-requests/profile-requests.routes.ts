import { Hono } from 'hono'

import { ipRateLimit } from '../../middleware/rate-limit.ts'
import { formBody } from '../../middleware/validate.ts'
import { profileRequestSchema } from './profile-request-schema.ts'
import { createProfileRequest } from './profile-requests.service.ts'

export const profileRequestsRoutes = new Hono().post(
    '/',
    ipRateLimit('profile-requests', 5, 60 * 60 * 1000, {
        message: 'Too many requests. Please try again in an hour.',
    }),
    formBody(
        profileRequestSchema,
        'Please check the form fields and try again.'
    ),
    async c => {
        const created = await createProfileRequest(c.req.valid('json'))
        return c.json({ id: created.id, success: true }, 201)
    }
)
