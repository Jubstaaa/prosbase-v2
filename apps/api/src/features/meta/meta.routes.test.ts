import { beforeEach, describe, expect, test } from 'bun:test'
import type { RouteMeta } from '@prosbase/shared'
import { app } from '../../index.ts'
import { cacheRedis, database } from '../../test/setup.ts'

const metaKeys = () => [...cacheRedis.entries.keys()].filter((key) => key.startsWith('meta:'))

async function meta(path: string) {
    const res = await app.request(`/api/meta?path=${encodeURIComponent(path)}`)
    return { res, body: (await res.json()) as RouteMeta }
}

beforeEach(() => {
    cacheRedis.entries.clear()
    database.reset()
})

describe('/api/meta', () => {
    test('a path with or without its leading slash is one cache entry', async () => {
        await meta('pros')
        await meta('/pros')

        expect(metaKeys()).toEqual(['meta:/pros'])
    })

    // Every distinct junk path would otherwise become its own five-minute Redis entry.
    test('not-found meta is served but never stored', async () => {
        const { res, body } = await meta('/no/such/page/here')

        expect(res.status).toBe(200)
        expect(body.status).toBe(404)
        expect(metaKeys()).toEqual([])
    })

    test('an overlong path is not found without looking anything up', async () => {
        const { body } = await meta(`/player/${'a'.repeat(300)}`)

        expect(body.status).toBe(404)
        expect(database.queries).toBe(0)
        expect(metaKeys()).toEqual([])
    })
})
