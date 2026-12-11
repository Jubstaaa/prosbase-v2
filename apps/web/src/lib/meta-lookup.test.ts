import type { RouteMeta } from '@prosbase/shared/api'

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { createMetaLookup } from './meta-lookup.ts'

const META: RouteMeta = {
    canonical: 'https://prosbase.com/player/faker',
    description: 'Pro player',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
    title: 'Faker',
}

const PATH = '/player/faker'

function lookupWith(answer: () => Response = () => Response.json(META)) {
    const requests: Request[] = []
    const logger = { error: vi.fn() }
    const lookup = createMetaLookup({
        apiOrigin: 'http://api.test:3001',
        fetchApi: request => {
            requests.push(request)
            return Promise.try(answer)
        },
        logger,
    })
    return { logger, lookup, requests }
}

describe('meta lookup', () => {
    beforeEach(() => {
        vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
        vi.useFakeTimers()
        vi.advanceTimersByTime(1)
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    test('asks the API meta endpoint with the encoded path', async () => {
        const { lookup, requests } = lookupWith()

        expect(await lookup('/pros/top lane')).toEqual(META)
        expect(requests[0]?.url).toBe(
            'http://api.test:3001/api/meta?path=%2Fpros%2Ftop%20lane'
        )
    })

    test('serves a path from memory for a minute, then asks the API again', async () => {
        const { lookup, requests } = lookupWith()

        await lookup(PATH)
        vi.advanceTimersByTime(59_000)
        await lookup(PATH)
        expect(requests).toHaveLength(1)

        vi.advanceTimersByTime(2000)
        expect(await lookup(PATH)).toEqual(META)
        expect(requests).toHaveLength(2)
    })

    test('concurrent lookups for a path share one request', async () => {
        const { lookup, requests } = lookupWith()

        await Promise.all([lookup(PATH), lookup(PATH), lookup(PATH)])

        expect(requests).toHaveLength(1)
    })

    test('replays the last good meta for as long as the API stays away', async () => {
        let healthy = true
        const { logger, lookup, requests } = lookupWith(() => {
            if (healthy) return Response.json(META)
            throw new TypeError('connection refused')
        })

        await lookup(PATH)
        healthy = false
        vi.advanceTimersByTime(5 * 60_000)

        for (const attempt of [1, 2]) {
            expect(await lookup(PATH)).toEqual(META)
            expect(requests).toHaveLength(1 + attempt)
        }
        expect(logger.error).toHaveBeenCalledTimes(2)
    })

    test('gives nothing when the API never answered for a path', async () => {
        const { lookup } = lookupWith(
            () => new Response('down', { status: 502 })
        )

        expect(await lookup(PATH)).toBeUndefined()
    })

    test('never caches a redirect or a 404, nor lets one replace the last good meta', async () => {
        let answer = () => Response.json(META)
        const { lookup, requests } = lookupWith(() => answer())

        await lookup(PATH)
        vi.advanceTimersByTime(61_000)
        answer = () => Response.json({ ...META, status: 404 })
        expect((await lookup(PATH))?.status).toBe(404)
        expect((await lookup(PATH))?.status).toBe(404)
        expect(requests).toHaveLength(3)

        answer = () => {
            throw new TypeError('connection refused')
        }
        expect(await lookup(PATH)).toEqual(META)
    })

    test('holds at most 5000 paths, dropping the least recently used', async () => {
        const { lookup, requests } = lookupWith()

        for (let i = 0; i <= 5000; i++) await lookup(`/player/p${i}`)
        expect(requests).toHaveLength(5001)

        await lookup('/player/p5000')
        expect(requests).toHaveLength(5001)
        await lookup('/player/p0')
        expect(requests).toHaveLength(5002)
    })
})
