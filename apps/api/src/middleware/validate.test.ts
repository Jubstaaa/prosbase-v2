import { describe, expect, test } from 'bun:test'
import { Hono } from 'hono'
import { declaredQuery } from './validate.ts'

const app = new Hono().get('/', declaredQuery(['search', 'role']), (c) => c.json(c.req.valid('query')))

describe('declaredQuery', () => {
    test('keeps only the declared params', async () => {
        const res = await app.request('/?search=faker&role=mid&other=1')

        expect(await res.json()).toEqual({ search: 'faker', role: 'mid' })
    })

    test('never rejects a request, whatever its query', async () => {
        const res = await app.request('/?search=a&search=b&role=')

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ search: ['a', 'b'], role: '' })
    })
})
