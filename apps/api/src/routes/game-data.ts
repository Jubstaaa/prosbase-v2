import { Hono } from 'hono'
import { cache, queryKey } from '../middleware/cache.ts'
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
} from '../services/game-data.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const gameDataRoute = new Hono()
const staticKey = queryKey('game-data')
const listKey = queryKey('game-data', ['page', 'limit', 'search'])

gameDataRoute.get('/ranks', cache(3600, staticKey), async (c) => {
    return c.json(await getRanks())
})

gameDataRoute.get('/regions', cache(3600, staticKey), async (c) => {
    return c.json(await getRegions())
})

gameDataRoute.get('/countries', cache(3600, listKey), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const search = c.req.query('search')

    if (search) {
        const { data, total } = await getCountriesPaginated({ search, limit, offset })
        return c.json(paginatedResponse(data, total, page, limit))
    }

    return c.json(await getCountries())
})

gameDataRoute.get('/leagues', cache(3600, listKey), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getLeagues({ search: c.req.query('search'), limit, offset })
    return c.json(paginatedResponse(data, total, page, limit))
})

gameDataRoute.get('/teams', cache(300, queryKey('game-data', ['page', 'limit', 'search', 'league'])), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getTeams({
        search: c.req.query('search'),
        league: c.req.query('league'),
        limit,
        offset,
    })
    return c.json(paginatedResponse(data, total, page, limit))
})

gameDataRoute.get('/leagues/:slug', cache(300, staticKey), async (c) => {
    const slug = c.req.param('slug')!
    const data = await getLeagueBySlug(slug)
    if (!data) return c.json({ error: 'League not found' }, 404)
    return c.json(data)
})

gameDataRoute.get('/teams/:slug', cache(300, staticKey), async (c) => {
    const slug = c.req.param('slug')!
    const data = await getTeamBySlug(slug)
    if (!data) return c.json({ error: 'Team not found' }, 404)
    return c.json(data)
})

gameDataRoute.get('/seasons', cache(3600, staticKey), async (c) => {
    return c.json(await getSeasons())
})

gameDataRoute.get('/patches', cache(3600, staticKey), async (c) => {
    return c.json(await getPatches())
})

export { gameDataRoute }
