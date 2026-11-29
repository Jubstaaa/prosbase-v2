import { Hono } from 'hono'
import { z } from 'zod'

import { pageOffset, paginatedResponse } from '../../../lib/pagination.ts'
import {
    flag,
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
    summonerAssignSchema,
    summonerCreateSchema,
    summonerFetchSchema,
} from '../admin-schemas.ts'
import {
    assignSummoner,
    createSummoner,
    deleteSummoner,
    exportSummoners,
    listSummoners,
    lookupRiotSummoner,
} from '../admin-summoners.service.ts'
import { xlsxResponse } from '../xlsx.ts'

const puuidParam = pathParams(
    z.object({ puuid: z.string().min(1).max(100) }),
    'Invalid puuid'
)

const summonerFilters = z.object({
    region: optionalText,
    search: optionalText,
    unassigned: flag,
})

const summonerListQuery = paginationQuery().extend(summonerFilters.shape)

export const summonersRoutes = new Hono()

    .post(
        '/summoners/fetch',
        adminAuth,
        jsonBody(summonerFetchSchema),
        async c => {
            const { gameName, region, tagLine } = c.req.valid('json')
            return c.json(await lookupRiotSummoner(gameName, tagLine, region))
        }
    )
    .post('/summoners', adminAuth, jsonBody(summonerCreateSchema), async c => {
        return c.json(await createSummoner(c.req.valid('json')), 201)
    })
    .get('/summoners', adminAuth, queryParams(summonerListQuery), async c => {
        const query = c.req.valid('query')
        const { limit, page } = query
        const { data, total } = await listSummoners(query, {
            limit,
            offset: pageOffset(query),
        })

        return c.json(paginatedResponse({ data, limit, page, total }))
    })
    .patch(
        '/summoners/:puuid',
        adminAuth,
        puuidParam,
        jsonBody(summonerAssignSchema),
        async c => {
            return c.json(
                await assignSummoner(
                    c.req.valid('param').puuid,
                    c.req.valid('json').playerId
                )
            )
        }
    )
    .delete('/summoners/:puuid', adminAuth, puuidParam, async c => {
        await deleteSummoner(c.req.valid('param').puuid)
        return c.json({ success: true })
    })
    .get(
        '/export/summoners',
        adminAuth,
        queryParams(summonerFilters),
        async c => {
            const rows = await exportSummoners(c.req.valid('query'))

            return xlsxResponse(
                c,
                `prosbase-summoners-${new Date().toISOString().slice(0, 10)}.xlsx`,
                [
                    { header: 'Game name', key: 'gameName', width: 24 },
                    { header: 'Tag', key: 'tagLine', width: 10 },
                    { header: 'Region', key: 'region', width: 8 },
                    { header: 'Rank', key: 'rank', width: 16 },
                    { header: 'LP', key: 'leaguePoints', width: 8 },
                    { header: 'Wins', key: 'wins', width: 8 },
                    { header: 'Losses', key: 'losses', width: 8 },
                    { header: 'Peak rank', key: 'peakedRank', width: 16 },
                    { header: 'Peak LP', key: 'peakedLp', width: 8 },
                    { header: 'Player', key: 'player', width: 20 },
                    { header: 'Player slug', key: 'playerSlug', width: 20 },
                    { header: 'Updated', key: 'updatedAt', width: 20 },
                ],
                rows
            )
        }
    )
