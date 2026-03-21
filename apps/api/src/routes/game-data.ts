import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import {
    getChampions, getItems, getRunes, getRanks,
    getRegions, getCountries, getLeagues, getTeams,
    getSeasons, getPatches,
} from '../services/game-data.service.ts'

const gameDataRoute = new Hono()

gameDataRoute.get('/champions', cache(3600), async (c) => {
    return c.json(await getChampions())
})

gameDataRoute.get('/items', cache(3600), async (c) => {
    return c.json(await getItems())
})

gameDataRoute.get('/runes', cache(3600), async (c) => {
    return c.json(await getRunes())
})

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
    return c.json(await getLeagues())
})

gameDataRoute.get('/teams', cache(300), async (c) => {
    return c.json(await getTeams())
})

gameDataRoute.get('/seasons', cache(3600), async (c) => {
    return c.json(await getSeasons())
})

gameDataRoute.get('/patches', cache(3600), async (c) => {
    return c.json(await getPatches())
})

export { gameDataRoute }
