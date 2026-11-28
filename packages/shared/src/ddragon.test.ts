import { afterEach, describe, expect, test } from 'bun:test'

import {
    fetchDdragonChampions,
    fetchDdragonJson,
    fetchLatestDdragonVersion,
    isChampionVariant,
} from './ddragon.ts'

const realFetch = globalThis.fetch

function respondWith(handler: (url: string) => Response) {
    const calls: string[] = []
    globalThis.fetch = ((input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : input.toString()
        calls.push(url)
        return Promise.resolve(handler(url))
    }) as typeof fetch
    return calls
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('fetchDdragonJson', () => {
    test('throws a clear error on an error response instead of parsing the error page', async () => {
        respondWith(
            () => new Response('<html>Forbidden</html>', { status: 403 })
        )

        await expect(
            fetchDdragonJson('https://ddragon.test/x.json')
        ).rejects.toThrow('Data Dragon request failed with status 403')
    })

    test('returns the parsed body', async () => {
        respondWith(() => Response.json({ ok: true }))

        expect(
            await fetchDdragonJson<{ ok: boolean }>(
                'https://ddragon.test/x.json'
            )
        ).toEqual({ ok: true })
    })
})

describe('fetchLatestDdragonVersion', () => {
    test('returns the first listed version', async () => {
        const calls = respondWith(() => Response.json(['16.1.1', '15.24.1']))

        expect(await fetchLatestDdragonVersion()).toBe('16.1.1')
        expect(calls).toEqual([
            'https://ddragon.leagueoflegends.com/api/versions.json',
        ])
    })

    test('throws on an error response', async () => {
        respondWith(() => Response.json({ error: 'nope' }, { status: 503 }))

        await expect(fetchLatestDdragonVersion()).rejects.toThrow('503')
    })

    test('throws on an empty version list', async () => {
        respondWith(() => Response.json([]))

        await expect(fetchLatestDdragonVersion()).rejects.toThrow(
            'empty version list'
        )
    })
})

describe('fetchDdragonChampions', () => {
    test('loads the given version and drops cosmetic variants', async () => {
        const calls = respondWith(() =>
            Response.json({
                data: { Ahri: { id: 'Ahri' }, Jade_Ahri: { id: 'Jade_Ahri' } },
            })
        )

        expect(await fetchDdragonChampions('16.1.1')).toEqual({
            Ahri: { id: 'Ahri' },
        })
        expect(calls).toEqual([
            'https://ddragon.leagueoflegends.com/cdn/16.1.1/data/en_US/champion.json',
        ])
    })

    test('throws on an error response instead of returning an empty list', async () => {
        respondWith(() => new Response('Not Found', { status: 404 }))

        await expect(fetchDdragonChampions('99.1.1')).rejects.toThrow('404')
    })
})

describe('isChampionVariant', () => {
    test('flags ddragon cosmetic variants', () => {
        expect(isChampionVariant('Jade_Ahri')).toBe(true)
        expect(isChampionVariant('Jade_LeeSin')).toBe(true)
    })

    test('leaves real champion ids alone', () => {
        for (const id of [
            'Ahri',
            'DrMundo',
            'LeeSin',
            'MonkeyKing',
            'KogMaw',
            'AurelionSol',
            'Nunu',
        ]) {
            expect(isChampionVariant(id)).toBe(false)
        }
    })
})
