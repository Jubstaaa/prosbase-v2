import { Hono } from 'hono'

import { failsAs } from '../../../lib/errors.ts'
import { pageOffset, paginatedResponse } from '../../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../../lib/query-params.ts'
import { adminAuth } from '../../../middleware/auth.ts'
import { jsonBody, queryParams } from '../../../middleware/validate.ts'
import {
    createPentakillVideo,
    deletePentakillVideo,
    listPentakills,
    listPentakillVideos,
    updatePentakillVideo,
} from '../admin-pentakills.service.ts'
import { pentakillVideoSchema } from '../admin-schemas.ts'
import { idParam } from './params.ts'

const searchListQuery = paginationQuery().extend({ search: optionalText })

export const pentakillsRoutes = new Hono()

    .get('/pentakills', adminAuth, queryParams(searchListQuery), async c => {
        const { limit, page, search } = c.req.valid('query')
        const offset = pageOffset({ limit, page })

        const { patch, rows, total } = await listPentakills({
            limit,
            offset,
            search,
        }).catch(
            failsAs('Failed to fetch pentakills', {
                logMessage: 'Listing pentakills failed',
            })
        )

        return c.json({
            ...paginatedResponse({ data: rows, limit, page, total }),
            patch,
        })
    })
    .get(
        '/pentakill-videos',
        adminAuth,
        queryParams(searchListQuery),
        async c => {
            const { limit, page, search } = c.req.valid('query')
            const offset = pageOffset({ limit, page })

            const { rows, total } = await listPentakillVideos({
                limit,
                offset,
                search,
            }).catch(
                failsAs('Failed to fetch pentakill videos', {
                    logMessage: 'Listing pentakill videos failed',
                })
            )

            return c.json(paginatedResponse({ data: rows, limit, page, total }))
        }
    )
    .post(
        '/pentakill-videos',
        adminAuth,
        jsonBody(pentakillVideoSchema),
        async c => {
            return c.json(await createPentakillVideo(c.req.valid('json')), 201)
        }
    )
    .patch(
        '/pentakill-videos/:id',
        adminAuth,
        idParam,
        jsonBody(pentakillVideoSchema),
        async c => {
            return c.json(
                await updatePentakillVideo(
                    c.req.valid('param').id,
                    c.req.valid('json')
                )
            )
        }
    )
    .delete('/pentakill-videos/:id', adminAuth, idParam, async c => {
        const id = c.req.valid('param').id

        await deletePentakillVideo(id)
        return c.json({ success: true })
    })
