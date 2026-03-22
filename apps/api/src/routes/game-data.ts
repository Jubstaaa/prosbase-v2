import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import {
    getRanks, getRegions, getCountries,
    getLeagues, getTeams, getSeasons, getPatches,
} from '../services/game-data.service.ts'
import { getPagination, paginatedResponse } from '../lib/utils.ts'

const gameDataRoute = new Hono()

gameDataRoute.get('/ranks', cache(3600), async (c) => {
    return c.json(await getRanks())
})

gameDataRoute.get('/regions', cache(3600), async (c) => {
    return c.json(await getRegions())
})

gameDataRoute.get('/countries', cache(3600), async (c) => {
    return c.json(await getCountries())
})

gameDataRoute.get('/leagues', cache(3600), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getLeagues({ limit, offset })
    return c.json(paginatedResponse(data, total, page, limit))
})

gameDataRoute.get('/teams', cache(300), async (c) => {
    const { page, limit, offset } = getPagination(c)
    const { data, total } = await getTeams({ limit, offset })
    return c.json(paginatedResponse(data, total, page, limit))
})

gameDataRoute.get('/seasons', cache(3600), async (c) => {
    return c.json(await getSeasons())
})

gameDataRoute.get('/patches', cache(3600), async (c) => {
    return c.json(await getPatches())
})

export { gameDataRoute }
