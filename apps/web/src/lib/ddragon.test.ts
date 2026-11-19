import { afterEach, describe, expect, test } from 'bun:test'

import { fetchChampions, fetchRunes, getLatestVersion } from './ddragon.ts'

const realFetch = globalThis.fetch

function respondWith(handler: (url: string) => Response) {
    const calls: string[] = []
    globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = String(input)
        calls.push(url)
        return handler(url)
    }) as typeof fetch
    return calls
}

function ddragon(overrides: { champions?: () => Response; runes?: () => Response } = {}) {
    return respondWith((url) => {
        if (url.includes('versions')) return Response.json(['16.1.1', '15.24.1'])
        if (url.includes('runesReforged')) return overrides.runes?.() ?? Response.json([{ id: 8000 }])
        return overrides.champions?.() ?? Response.json({ data: { Ahri: { id: 'Ahri' }, Jade_Ahri: { id: 'Jade_Ahri' } } })
    })
}

afterEach(() => {
    globalThis.fetch = realFetch
})

// The version is cached at module level once it loads, so the failure cases come first.
describe('getLatestVersion', () => {
    test('does not cache a failed lookup', async () => {
        respondWith(() => {
            throw new TypeError('network down')
        })
        await expect(getLatestVersion()).rejects.toThrow('network down')

        respondWith(() => Response.json({ error: 'nope' }, { status: 503 }))
        await expect(getLatestVersion()).rejects.toThrow('503')

        ddragon()
        expect(await getLatestVersion()).toBe('16.1.1')
    })

    test('asks Data Dragon only once after it has answered', async () => {
        const calls = ddragon()

        expect(await getLatestVersion()).toBe('16.1.1')
        expect(calls).toHaveLength(0)
    })
})

describe('fetchChampions', () => {
    test('rejects on an error response instead of returning an empty list', async () => {
        ddragon({ champions: () => new Response('<html>Forbidden</html>', { status: 403 }) })

        await expect(fetchChampions()).rejects.toThrow('403')
    })

    test('drops cosmetic variants', async () => {
        ddragon()

        expect(Object.keys(await fetchChampions())).toEqual(['Ahri'])
    })
})

describe('fetchRunes', () => {
    test('rejects on an error response and loads on the next attempt', async () => {
        ddragon({ runes: () => Response.json({ message: 'Forbidden' }, { status: 403 }) })
        await expect(fetchRunes()).rejects.toThrow('403')

        ddragon()
        expect<unknown>(await fetchRunes()).toEqual([{ id: 8000 }])
    })
})
