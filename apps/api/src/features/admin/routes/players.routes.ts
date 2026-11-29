import { Hono } from 'hono'
import { z } from 'zod'

import { pageOffset, paginatedResponse } from '../../../lib/pagination.ts'
import {
    lenientInt,
    optionalText,
    paginationQuery,
} from '../../../lib/query-params.ts'
import { adminAuth } from '../../../middleware/auth.ts'
import {
    jsonBody,
    pathParams,
    queryParams,
} from '../../../middleware/validate.ts'
import {
    exportPlayers,
    listManualPlayers,
    searchPlayers,
} from '../admin-players-list.service.ts'
import { mergeManualPlayer } from '../admin-players-merge.service.ts'
import {
    createManualPlayer,
    deleteManualPlayer,
    setWomenLeague,
    updateManualPlayer,
} from '../admin-players.service.ts'
import {
    manualPlayerSchema,
    mergePlayerSchema,
    womenLeagueSchema,
} from '../admin-schemas.ts'
import { xlsxResponse } from '../xlsx.ts'

const manualPlayerIdParam = pathParams(
    z.object({ id: z.coerce.number().int().negative() }),
    'Invalid id'
)

const playerIdParam = pathParams(
    z.object({
        id: z.coerce
            .number()
            .int()
            .refine(id => id !== 0),
    }),
    'Invalid id'
)

const playerFilters = z.object({
    accounts: optionalText,
    search: optionalText,
    source: optionalText,
})

const playerSearchQuery = z.object({
    limit: lenientInt(50, 200),
    search: optionalText,
    source: optionalText,
})

const MANUAL_PLAYER_PAGE_SIZE = 20

const manualPlayerListQuery = paginationQuery(MANUAL_PLAYER_PAGE_SIZE).extend(
    playerFilters.shape
)

export const playersRoutes = new Hono()

    .get('/players', adminAuth, queryParams(playerSearchQuery), async c => {
        return c.json(await searchPlayers(c.req.valid('query')))
    })
    .get('/export/players', adminAuth, queryParams(playerFilters), async c => {
        const rows = await exportPlayers(c.req.valid('query'))

        return xlsxResponse(
            c,
            `prosbase-players-${new Date().toISOString().slice(0, 10)}.xlsx`,
            [
                { header: 'Roster name', key: 'rosterName', width: 20 },
                { header: 'Real name', key: 'realName', width: 24 },
                { header: 'Slug', key: 'slug', width: 20 },
                { header: 'Source', key: 'source', width: 46 },
                { header: 'Role', key: 'role', width: 10 },
                { header: 'Team', key: 'team', width: 24 },
                { header: 'Countries', key: 'countries', width: 12 },
                { header: 'Accounts', key: 'accounts', width: 10 },
                { header: 'Peak rank', key: 'peakRank', width: 16 },
                { header: 'Peak LP', key: 'peakLeaguePoints', width: 10 },
                { header: 'Peak region', key: 'peakRegion', width: 10 },
            ],
            rows
        )
    })
    .get(
        '/manual-players',
        adminAuth,
        queryParams(manualPlayerListQuery),
        async c => {
            const query = c.req.valid('query')
            const { limit, page } = query
            const { data, total } = await listManualPlayers(query, {
                limit,
                offset: pageOffset(query),
            })

            return c.json(paginatedResponse({ data, limit, page, total }))
        }
    )
    .post(
        '/manual-players',
        adminAuth,
        jsonBody(manualPlayerSchema),
        async c => {
            return c.json(await createManualPlayer(c.req.valid('json')), 201)
        }
    )
    .patch(
        '/manual-players/:id',
        adminAuth,
        manualPlayerIdParam,
        jsonBody(manualPlayerSchema),
        async c => {
            return c.json(
                await updateManualPlayer(
                    c.req.valid('param').id,
                    c.req.valid('json')
                )
            )
        }
    )
    .delete('/manual-players/:id', adminAuth, manualPlayerIdParam, async c => {
        await deleteManualPlayer(c.req.valid('param').id)
        return c.json({ success: true })
    })
    .patch(
        '/players/:id/women-league',
        adminAuth,
        playerIdParam,
        jsonBody(womenLeagueSchema),
        async c => {
            return c.json(
                await setWomenLeague(
                    c.req.valid('param').id,
                    c.req.valid('json').womenLeague
                )
            )
        }
    )
    .post(
        '/manual-players/:id/merge',
        adminAuth,
        manualPlayerIdParam,
        jsonBody(mergePlayerSchema),
        async c => {
            await mergeManualPlayer(
                c.req.valid('param').id,
                c.req.valid('json').targetPlayerId
            )
            return c.json({ success: true })
        }
    )
