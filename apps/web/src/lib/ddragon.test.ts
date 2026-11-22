import { afterEach, describe, expect, test } from 'bun:test'

import {
    fetchChampions,
    fetchRunes,
    getChampionIcon,
    getLatestVersion,
    getPerkIcon,
    groupItemsByTimestamp,
    resetLatestVersion,
    type DdragonRuneTree,
} from './ddragon.ts'

const realFetch = globalThis.fetch

function respondWith(handler: (url: string) => Response) {
    const calls: string[] = []
    // The client always calls fetch with a URL string.
    globalThis.fetch = ((url: string) => {
        calls.push(url)
        return Promise.resolve(handler(url))
    }) as unknown as typeof fetch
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

// The preload starts every test with the version already known; these cases look it up.
describe('getLatestVersion', () => {
    test('does not cache a failed lookup', async () => {
        resetLatestVersion()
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
        resetLatestVersion()
        const calls = ddragon()

        expect(await getLatestVersion()).toBe('16.1.1')
        expect(await getLatestVersion()).toBe('16.1.1')
        expect(calls.filter((url) => url.includes('versions'))).toHaveLength(1)
    })

    test('starts from the version the preload gave it, without asking Data Dragon', async () => {
        const calls = ddragon()

        expect(await getLatestVersion()).toBe('15.1.1')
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

describe('groupItemsByTimestamp', () => {
    test('groups purchases within the threshold of the first one in each shop visit, in time order', () => {
        const groups = groupItemsByTimestamp([
            { itemId: 3, timestamp: 400_000 },
            { itemId: 1, timestamp: 0 },
            { itemId: 2, timestamp: 25_000 },
            { itemId: 4, timestamp: 425_000 },
            { itemId: 5, timestamp: 431_000 },
        ])

        expect(groups.map((group) => group.map((item) => item.itemId))).toEqual([[1, 2], [3, 4], [5]])
        expect(groups[1]?.[0]).toMatchObject({ minutes: '6', seconds: '40' })
    })

    test('returns no groups for no purchases', () => {
        expect(groupItemsByTimestamp([])).toEqual([])
    })
})

describe('getChampionIcon', () => {
    test('serves the champion squares the site hosts itself from /champions', () => {
        expect(getChampionIcon('Ahri.png')).toBe('/champions/Ahri.webp')
        expect(getChampionIcon('MonkeyKing.png')).toBe('/champions/MonkeyKing.webp')
    })

    test('falls back to Data Dragon for a champion newer than the self-hosted icons', () => {
        expect(getChampionIcon('Newchamp.png')).toBe('https://ddragon.leagueoflegends.com/cdn/15.1.1/img/champion/Newchamp.png')
    })
})

describe('getPerkIcon', () => {
    function tree(id: number, perkId: number): DdragonRuneTree {
        const perk = { id: perkId, key: `perk${perkId}`, icon: `perk-images/${perkId}.png`, name: `Perk ${perkId}` }
        return { id, key: `tree${id}`, icon: `perk-images/${id}.png`, name: `Tree ${id}`, slots: [{ runes: [perk] }] }
    }

    test('serves the runes the site hosts itself from /runes, whatever was looked up before', () => {
        const precision = tree(8000, 8005)
        const domination = tree(8100, 8112)

        expect(getPerkIcon(8005, [precision])).toBe('/runes/8005.webp')
        expect(getPerkIcon(8112, [precision, domination])).toBe('/runes/8112.webp')
        expect(getPerkIcon(8100, [domination])).toBe('/runes/8100.webp')
    })

    test('falls back to Data Dragon for a rune newer than the self-hosted icons', () => {
        expect(getPerkIcon(99001, [tree(99000, 99001)])).toBe('https://ddragon.leagueoflegends.com/cdn/img/perk-images/99001.png')
    })

    test('returns an empty string for a perk the trees do not contain', () => {
        expect(getPerkIcon(9999, [tree(8000, 8005)])).toBe('')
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
