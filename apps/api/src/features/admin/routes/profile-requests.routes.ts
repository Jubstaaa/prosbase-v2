import { PROFILE_REQUEST_STATUSES } from '@prosbase/db'
import { Hono } from 'hono'
import { z } from 'zod'

import { pageOffset, paginatedResponse } from '../../../lib/pagination.ts'
import { paginationQuery } from '../../../lib/query-params.ts'
import { adminAuth } from '../../../middleware/auth.ts'
import { jsonBody, queryParams } from '../../../middleware/validate.ts'
import {
    listProfileRequests,
    updateProfileRequestStatus,
} from '../../profile-requests/profile-requests.service.ts'
import { profileRequestStatusSchema } from '../admin-schemas.ts'
import { idParam } from './params.ts'

const profileRequestListQuery = paginationQuery().extend({
    status: z
        .string()
        .pipe(z.enum(PROFILE_REQUEST_STATUSES))
        .optional()
        .catch(undefined),
})

export const profileRequestsRoutes = new Hono()

    .get(
        '/profile-requests',
        adminAuth,
        queryParams(profileRequestListQuery),
        async c => {
            const { limit, page, status } = c.req.valid('query')
            const { rows, total } = await listProfileRequests({
                limit,
                offset: pageOffset({ limit, page }),
                status,
            })

            return c.json(paginatedResponse({ data: rows, limit, page, total }))
        }
    )
    .patch(
        '/profile-requests/:id',
        adminAuth,
        idParam,
        jsonBody(profileRequestStatusSchema),
        async c => {
            return c.json(
                await updateProfileRequestStatus(
                    c.req.valid('param').id,
                    c.req.valid('json').status
                )
            )
        }
    )
