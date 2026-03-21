import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getPentakills } from '../services/pentakill.service.ts'
import { getPagination } from '../lib/utils.ts'

const pentakillsRoute = new Hono()

pentakillsRoute.get('/', cache(120), async (c) => {
    const { limit, offset } = getPagination(c)
    const data = await getPentakills({
        search: c.req.query('search'),
        limit,
        offset,
    })
    return c.json(data)
})

export { pentakillsRoute }
