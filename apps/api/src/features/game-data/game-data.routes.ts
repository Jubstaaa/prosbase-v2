import { Hono } from 'hono'

import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams, slugParam } from '../../middleware/validate.ts'
import {
    getCountries,
    getLeagueBySlug,
    getLeagues,
    getRanks,
    getRegions,
    getSeasons,
    getTeamBySlug,
    getTeams,
} from './game-data.service.ts'

const LIST_PARAMS = ['page', 'limit', 'search'] as const
const TEAM_LIST_PARAMS = [...LIST_PARAMS, 'league'] as const
const staticKey = queryKey('game-data')
const listKey = queryKey('game-data', LIST_PARAMS)

const countriesKey = queryKey('game-data:v2', LIST_PARAMS)
const listQuery = paginationQuery().extend({ search: optionalText })
const teamListQuery = listQuery.extend({ league: optionalText })

export const gameDataRoutes = new Hono()
    .get('/ranks', cache({ key: staticKey, ttl: 3600 }), c => {
        return c.json(getRanks())
    })
    .get('/regions', cache({ key: staticKey, ttl: 3600 }), c => {
        return c.json(getRegions())
    })
    .get(
        '/countries',
        cache({ key: countriesKey, ttl: 3600 }),
        queryParams(listQuery),
        async c => {
            const { limit, page, search } = c.req.valid('query')
            const { data, total } = await getCountries({
                limit,
                offset: pageOffset({ limit, page }),
                search,
            })
            return c.json(paginatedResponse({ data, limit, page, total }))
        }
    )
    .get(
        '/leagues',
        cache({ key: listKey, ttl: 3600 }),
        queryParams(listQuery),
        async c => {
            const { limit, page, search } = c.req.valid('query')
            const { data, total } = await getLeagues({
                limit,
                offset: pageOffset({ limit, page }),
                search,
            })
            return c.json(paginatedResponse({ data, limit, page, total }))
        }
    )
    .get(
        '/teams',
        cache({ key: queryKey('game-data', TEAM_LIST_PARAMS), ttl: 300 }),
        queryParams(teamListQuery),
        async c => {
            const { league, limit, page, search } = c.req.valid('query')
            const { data, total } = await getTeams({
                league,
                limit,
                offset: pageOffset({ limit, page }),
                search,
            })
            return c.json(paginatedResponse({ data, limit, page, total }))
        }
    )
    .get(
        '/leagues/:slug',
        cache({ key: staticKey, ttl: 300 }),
        slugParam,
        async c => {
            return c.json(await getLeagueBySlug(c.req.valid('param').slug))
        }
    )
    .get(
        '/teams/:slug',
        cache({ key: staticKey, ttl: 300 }),
        slugParam,
        async c => {
            return c.json(await getTeamBySlug(c.req.valid('param').slug))
        }
    )
    .get('/seasons', cache({ key: staticKey, ttl: 3600 }), async c => {
        return c.json(await getSeasons())
    })
