import { Hono } from 'hono'
import { cache } from '../middleware/cache.ts'
import { getGhostPlayers, getGhostDetail, submitGhostClaim } from '../services/ghost.service.ts'

export const ghostsRoute = new Hono()

ghostsRoute.get('/', cache(60), async (c) => {
    const page = Number(c.req.query('page') || '1')
    const limit = Number(c.req.query('limit') || '50')

    const data = await getGhostPlayers(page, limit)
    return c.json(data)
})

ghostsRoute.get('/:id', cache(60), async (c) => {
    const id = Number(c.req.param('id'))
    const data = await getGhostDetail(id)
    if (!data) return c.json({ error: 'Not found' }, 404)
    return c.json(data)
})

ghostsRoute.post('/:id/claim', async (c) => {
    const id = Number(c.req.param('id'))
    const body = await c.req.json()

    if (!body.name || !body.proof) {
        return c.json({ error: 'Name and proof are required' }, 400)
    }

    await submitGhostClaim({
        summonerId: id,
        name: body.name,
        surname: body.surname ?? '',
        role: body.role ?? '',
        proof: body.proof,
        socialMediaAccounts: body.socialMediaAccounts ?? '',
    })

    return c.json({ success: true })
})
