import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'
import { z } from 'zod'

import { errorHandler } from './error.ts'
import { jsonBody, pathParams, queryParams } from './validate.ts'

describe('pathParams', () => {
    const app = new Hono().get(
        '/items/:id',
        pathParams(
            z.object({ id: z.coerce.number().int().positive() }),
            'Invalid id'
        ),
        c => c.json(c.req.valid('param'))
    )

    app.onError(errorHandler)

    test('passes the parsed params on', async () => {
        expect(await (await app.request('/items/12')).json()).toEqual({
            id: 12,
        })
    })

    test("answers 400 with the route's own message", async () => {
        for (const id of ['abc', '0', '-1', '1.5']) {
            const res = await app.request(`/items/${id}`)
            expect(res.status).toBe(400)
            expect(await res.json()).toEqual({ error: 'Invalid id' })
        }
    })
})

describe('queryParams', () => {
    const app = new Hono().get(
        '/',
        queryParams(z.object({ limit: z.coerce.number().int().catch(20) })),
        c => c.json(c.req.valid('query'))
    )

    test('a schema with defaults answers malformed queries instead of rejecting them', async () => {
        const res = await app.request('/?limit=abc&limit=2&other=1')

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ limit: 20 })
    })

    test('a repeated param is read by its first value, like c.req.query()', async () => {
        expect(await (await app.request('/?limit=2&limit=abc')).json()).toEqual(
            { limit: 2 }
        )
    })
})

describe('jsonBody', () => {
    const app = new Hono().post(
        '/',
        jsonBody(z.strictObject({ links: z.array(z.url()), name: z.string() })),
        c => c.json(c.req.valid('json'))
    )
    app.onError(errorHandler)
    const post = async (body: object) => {
        const res = await app.request('/', {
            body: JSON.stringify(body),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        })
        return [res.status, (await res.json()) as unknown]
    }

    test('names the field that failed', async () => {
        expect(await post({ links: ['nope'], name: 'a' })).toEqual([
            400,
            { error: 'links.0: Invalid URL' },
        ])
    })

    test('names the fields a strict body does not know', async () => {
        expect(
            await post({ extra: 1, links: [], name: 'a', summonerIds: [] })
        ).toEqual([400, { error: 'Unknown fields: extra, summonerIds' }])
    })
})
