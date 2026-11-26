import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { app } from '../../index.ts'
import { database } from '../../test/setup.ts'
import { clearChampionCache } from '../../lib/champions.ts'
import { clearSitemapCache } from './sitemap.service.ts'

// Data Dragon is down for these tests: the sitemap must still be served without champions.
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>

beforeEach(() => {
    database.reset()
    database.query = () => Promise.resolve([])
    clearSitemapCache()
    clearChampionCache()
    fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('down', { status: 503 }))
})

afterEach(() => {
    fetchSpy.mockRestore()
})

describe('/api/sitemap.xml', () => {
    test('serves the index as XML that the edge may cache', async () => {
        const res = await app.request('/api/sitemap.xml')

        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toStartWith('application/xml')
        expect(res.headers.get('cache-control')).toContain('public')
        expect(await res.text()).toContain('<sitemapindex')
    })

    test('serves a listed file', async () => {
        const res = await app.request('/api/sitemaps/static.xml')

        expect(res.status).toBe(200)
        expect(await res.text()).toContain('<urlset')
    })

    test('a file that is not rendered is not found', async () => {
        const res = await app.request('/api/sitemaps/players-9.xml')

        expect(res.status).toBe(404)
    })

    test('the files are built once and then served from memory', async () => {
        await app.request('/api/sitemap.xml')
        const afterFirst = database.queries
        await app.request('/api/sitemaps/static.xml')

        expect(afterFirst).toBeGreaterThan(0)
        expect(database.queries).toBe(afterFirst)
    })
})
