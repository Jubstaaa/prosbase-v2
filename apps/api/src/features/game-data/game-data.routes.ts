import { Hono } from 'hono'
import { cache, queryKey } from '../../middleware/cache.ts'
import { queryParams } from '../../middleware/validate.ts'
import {
    getRanks,
    getRegions,
    getCountries,
    getLeagues,
    getLeagueBySlug,
    getTeams,
    getTeamBySlug,
    getSeasons,
    getPatches,
    getCountriesPaginated,
} from './game-data.service.ts'
import { pageOffset, paginatedResponse } from '../../lib/pagination.ts'
import { optionalText, paginationQuery } from '../../lib/query-params.ts'

const LIST_PARAMS = ['page', 'limit', 'search'] as const
const TEAM_LIST_PARAMS = [...LIST_PARAMS, 'league'] as const
const staticKey = queryKey('game-data')
const listKey = queryKey('game-data', LIST_PARAMS)
const listQuery = paginationQuery().extend({ search: optionalText })
const teamListQuery = listQuery.extend({ league: optionalText })

const gameDataRoute = new Hono()
    .get('/ranks', cache(3600, staticKey), async (c) => {
        return c.json(await getRanks())
    })
    .get('/regions', cache(3600, staticKey), async (c) => {
        return c.json(await getRegions())
    })
    .get('/countries', cache(3600, listKey), queryParams(listQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')

        if (search) {
            const { data, total } = await getCountriesPaginated({ search, limit, offset: pageOffset({ page, limit }) })
            return c.json(paginatedResponse(data, total, page, limit))
        }

        return c.json(await getCountries())
    })
    .get('/leagues', cache(3600, listKey), queryParams(listQuery), async (c) => {
        const { page, limit, search } = c.req.valid('query')
        const { data, total } = await getLeagues({ search, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/teams', cache(300, queryKey('game-data', TEAM_LIST_PARAMS)), queryParams(teamListQuery), async (c) => {
        const { page, limit, search, league } = c.req.valid('query')
        const { data, total } = await getTeams({ search, league, limit, offset: pageOffset({ page, limit }) })
        return c.json(paginatedResponse(data, total, page, limit))
    })
    .get('/leagues/:slug', cache(300, staticKey), async (c) => {
        const slug = c.req.param('slug')!
        const data = await getLeagueBySlug(slug)
        if (!data) return c.json({ error: 'League not found' }, 404)
        return c.json(data)
    })
    .get('/teams/:slug', cache(300, staticKey), async (c) => {
        const slug = c.req.param('slug')!
        const data = await getTeamBySlug(slug)
        if (!data) return c.json({ error: 'Team not found' }, 404)
        return c.json(data)
    })
    .get('/seasons', cache(3600, staticKey), async (c) => {
        return c.json(await getSeasons())
    })
    .get('/patches', cache(3600, staticKey), async (c) => {
        return c.json(await getPatches())
    })

export { gameDataRoute }
