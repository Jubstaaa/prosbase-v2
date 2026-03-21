import { Hono } from 'hono'
import { search } from '../services/search.service.ts'

const searchRoute = new Hono()

searchRoute.get('/', async (c) => {
    const q = c.req.query('q')
    if (!q || q.length < 2) return c.json({ players: [], teams: [] })
    const data = await search(q)
    return c.json(data)
})

export { searchRoute }
