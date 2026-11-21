import { Hono } from 'hono'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams, slugParam } from '../../middleware/validate.ts'
import {
    getRanks,
    getRegions,
    getCountries,
    getLeagues,
    getLeagueBySlug,
    getTeams,
    getTeamBySlug,
    getSeasons,
} from './game-data.service.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'

const LIST_PARAMS = ['page', 'limit', 'search'] as const
const TEAM_LIST_PARAMS = [...LIST_PARAMS, 'league'] as const
const staticKey = queryKey('game-data')
const listKey = queryKey('game-data', LIST_PARAMS)
// v2: /countries changed from a bare list to a page; entries under the old key hold the list.
const countriesKey = queryKey('game-data:v2', LIST_PARAMS)
const listQuery = paginationQuery().extend({ search: optionalText })
const teamListQuery = listQuery.extend({ league: optionalText })

export const gameDataRoutes = new Hono()
    .get('/ranks', cache({ ttl: 3600, key: staticKey }), (c) => {
        return c.json(getRanks())
    })
    .get('/regions', cache({ ttl: 3600, key: staticKey }), (c) => {
        return c.json(getRegions())
    })
    .get('/countries', cache({ ttl: 3600, key: countriesKey }), queryParams(listQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const { data, total } = await getCountries({ search, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/leagues', cache({ ttl: 3600, key: listKey }), queryParams(listQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const { data, total } = await getLeagues({ search, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/teams', cache({ ttl: 300, key: queryKey('game-data', TEAM_LIST_PARAMS) }), queryParams(teamListQuery), async (c) => {
        const { page, limit, search, league } = c.req.valid('query')
        const { data, total } = await getTeams({ search, league, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/leagues/:slug', cache({ ttl: 300, key: staticKey }), slugParam, async (c) => {
        return c.json(await getLeagueBySlug(c.req.valid('param').slug))
    })
    .get('/teams/:slug', cache({ ttl: 300, key: staticKey }), slugParam, async (c) => {
        return c.json(await getTeamBySlug(c.req.valid('param').slug))
    })
    .get('/seasons', cache({ ttl: 3600, key: staticKey }), async (c) => {
        return c.json(await getSeasons())
    })
