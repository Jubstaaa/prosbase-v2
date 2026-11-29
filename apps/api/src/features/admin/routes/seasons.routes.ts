import { Hono } from 'hono'

import { adminAuth } from '../../../middleware/auth.ts'
import { jsonBody } from '../../../middleware/validate.ts'
import { getSeasons } from '../../game-data/game-data.service.ts'
import {
    regionWindowSchema,
    regionWindowUpdateSchema,
    seasonSchema,
    splitCreateSchema,
    splitUpdateSchema,
} from '../admin-schemas.ts'
import {
    createSeason,
    createSplit,
    setCurrentSplit,
    updateRegionWindow,
    updateSeason,
    updateSplit,
    upsertRegionWindow,
} from '../admin-seasons.service.ts'
import { idParam } from './params.ts'

export const seasonsRoutes = new Hono()

    .get('/seasons', adminAuth, async c => {
        return c.json(await getSeasons())
    })
    .post('/seasons', adminAuth, jsonBody(seasonSchema), async c => {
        return c.json(await createSeason(c.req.valid('json')), 201)
    })
    .patch(
        '/seasons/:id',
        adminAuth,
        idParam,
        jsonBody(seasonSchema),
        async c => {
            return c.json(
                await updateSeason(c.req.valid('param').id, c.req.valid('json'))
            )
        }
    )
    .post('/splits', adminAuth, jsonBody(splitCreateSchema), async c => {
        return c.json(await createSplit(c.req.valid('json')), 201)
    })
    .patch(
        '/splits/:id',
        adminAuth,
        idParam,
        jsonBody(splitUpdateSchema),
        async c => {
            return c.json(
                await updateSplit(c.req.valid('param').id, c.req.valid('json'))
            )
        }
    )
    .post('/splits/:id/current', adminAuth, idParam, async c => {
        return c.json(await setCurrentSplit(c.req.valid('param').id))
    })
    .post(
        '/split-region-windows',
        adminAuth,
        jsonBody(regionWindowSchema),
        async c => {
            return c.json(await upsertRegionWindow(c.req.valid('json')), 201)
        }
    )
    .patch(
        '/split-region-windows/:id',
        adminAuth,
        idParam,
        jsonBody(regionWindowUpdateSchema),
        async c => {
            return c.json(
                await updateRegionWindow(
                    c.req.valid('param').id,
                    c.req.valid('json')
                )
            )
        }
    )
