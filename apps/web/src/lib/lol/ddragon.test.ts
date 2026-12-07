import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, test } from 'bun:test'

import {
    ddragonImages,
    ddragonQueries,
    type DdragonRuneTree,
    groupItemsByTimestamp,
} from './ddragon.ts'

const images = ddragonImages('15.1.1')

function client() {
    return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

const realFetch = globalThis.fetch

function ddragon(
    overrides: { champions?: () => Response; runes?: () => Response } = {}
) {
    return respondWith(url => {
        if (url.includes('versions'))
            return Response.json(['16.1.1', '15.24.1'])
        if (url.includes('runesReforged'))
            return overrides.runes?.() ?? Response.json([{ id: 8000 }])
        return (
            overrides.champions?.() ??
            Response.json({
                data: { Ahri: { id: 'Ahri' }, Jade_Ahri: { id: 'Jade_Ahri' } },
            })
        )
    })
}

function respondWith(handler: (url: string) => Response) {
    const calls: string[] = []

    globalThis.fetch = ((url: string) => {
        calls.push(url)
        return Promise.resolve(handler(url))
    }) as unknown as typeof fetch
    return calls
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('ddragonQueries.champions', () => {
    test('reads the champion list of the version it is given', async () => {
        const calls = ddragon()

        await client().query(ddragonQueries.champions('16.1.1'))

        expect(calls).toEqual([
            'https://ddragon.leagueoflegends.com/cdn/16.1.1/data/en_US/champion.json',
        ])
    })

    test('rejects on an error response instead of returning an empty list', async () => {
        ddragon({
            champions: () =>
                new Response('<html>Forbidden</html>', { status: 403 }),
        })

        await expect(
            client().query(ddragonQueries.champions('16.1.1'))
        ).rejects.toThrow('403')
    })

    test('drops cosmetic variants', async () => {
        ddragon()

        const champions = await client().query(
            ddragonQueries.champions('16.1.1')
        )

        expect(Object.keys(champions)).toEqual(['Ahri'])
    })
})

describe('groupItemsByTimestamp', () => {
    test('groups purchases within the threshold of the first one in each shop visit, in time order', () => {
        const groups = groupItemsByTimestamp([
            { itemId: 3, timestamp: 400_000 },
            { itemId: 1, timestamp: 0 },
            { itemId: 2, timestamp: 25_000 },
            { itemId: 4, timestamp: 425_000 },
            { itemId: 5, timestamp: 431_000 },
        ])

        expect(groups.map(group => group.map(item => item.itemId))).toEqual([
            [1, 2],
            [3, 4],
            [5],
        ])
        expect(groups[1]?.[0]).toMatchObject({ minutes: '6', seconds: '40' })
    })

    test('returns no groups for no purchases', () => {
        expect(groupItemsByTimestamp([])).toEqual([])
    })
})

describe('ddragonImages.champion', () => {
    test('serves the champion squares the site hosts itself from /champions', () => {
        expect(images.champion('Ahri.png')).toBe('/champions/Ahri.webp')
        expect(images.champion('MonkeyKing.png')).toBe(
            '/champions/MonkeyKing.webp'
        )
    })

    test('falls back to Data Dragon for a champion newer than the self-hosted icons', () => {
        expect(images.champion('Newchamp.png')).toBe(
            'https://ddragon.leagueoflegends.com/cdn/15.1.1/img/champion/Newchamp.png'
        )
    })
})

describe('ddragonImages.perk', () => {
    function tree(id: number, perkId: number): DdragonRuneTree {
        const perk = {
            icon: `perk-images/${perkId}.png`,
            id: perkId,
            key: `perk${perkId}`,
            name: `Perk ${perkId}`,
        }
        return {
            icon: `perk-images/${id}.png`,
            id,
            key: `tree${id}`,
            name: `Tree ${id}`,
            slots: [{ runes: [perk] }],
        }
    }

    test('serves the runes the site hosts itself from /runes, whatever was looked up before', () => {
        const precision = tree(8000, 8005)
        const domination = tree(8100, 8112)

        expect(images.perk(8005, [precision])).toBe('/runes/8005.webp')
        expect(images.perk(8112, [precision, domination])).toBe(
            '/runes/8112.webp'
        )
        expect(images.perk(8100, [domination])).toBe('/runes/8100.webp')
    })

    test('falls back to Data Dragon for a rune newer than the self-hosted icons', () => {
        expect(images.perk(99001, [tree(99000, 99001)])).toBe(
            'https://ddragon.leagueoflegends.com/cdn/img/perk-images/99001.png'
        )
    })

    test('returns an empty string for a perk the trees do not contain', () => {
        expect(images.perk(9999, [tree(8000, 8005)])).toBe('')
    })
})

describe('ddragonQueries.runes', () => {
    test('rejects on an error response and loads on the next attempt', async () => {
        ddragon({
            runes: () =>
                Response.json({ message: 'Forbidden' }, { status: 403 }),
        })
        await expect(
            client().query(ddragonQueries.runes('16.1.1'))
        ).rejects.toThrow('403')

        ddragon()
        const runes: unknown = await client().query(
            ddragonQueries.runes('16.1.1')
        )
        expect(runes).toEqual([{ id: 8000 }])
    })
})
