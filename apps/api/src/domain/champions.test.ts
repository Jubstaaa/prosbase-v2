import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    test,
    vi,
} from 'vitest'

import { requestUrl } from '../test/setup.ts'
import {
    type ChampionEntry,
    clearChampionCache,
    filterChampions,
    findChampionBySlug,
    getChampionList,
} from './champions.ts'

const LIST: ChampionEntry[] = [
    { id: 'Ahri', name: 'Ahri', title: 'the Nine-Tailed Fox' },
    { id: 'Akali', name: 'Akali', title: 'the Rogue Assassin' },
    { id: 'Akshan', name: 'Akshan', title: 'the Rogue Sentinel' },
    { id: 'DrMundo', name: 'Dr. Mundo', title: 'the Madman of Zaun' },
    { id: 'Kaisa', name: "Kai'Sa", title: 'Daughter of the Void' },
    { id: 'LeeSin', name: 'Lee Sin', title: 'the Blind Monk' },
]

describe('filterChampions', () => {
    test('matches by prefix', () => {
        const result = filterChampions(LIST, 'ak', 8)
        expect(result.map(c => c.name)).toEqual(['Akali', 'Akshan'])
    })

    test('exact name outranks other prefix matches', () => {
        const list: ChampionEntry[] = [
            { id: 'Akshan', name: 'Akshan', title: null },
            { id: 'Ak', name: 'Ak', title: null },
        ]
        expect(filterChampions(list, 'ak', 8)[0]?.name).toBe('Ak')
    })

    test('prefix match outranks mid-string match', () => {
        const result = filterChampions(LIST, 'sin', 8)
        expect(result.map(c => c.name)).toEqual(['Lee Sin'])
    })

    test('is case insensitive', () => {
        expect(filterChampions(LIST, 'AHRI', 8)[0]?.name).toBe('Ahri')
    })

    test('matches names containing punctuation and spaces', () => {
        expect(filterChampions(LIST, 'dr.', 8)[0]?.name).toBe('Dr. Mundo')
        expect(filterChampions(LIST, 'lee s', 8)[0]?.name).toBe('Lee Sin')
        expect(filterChampions(LIST, "kai'", 8)[0]?.name).toBe("Kai'Sa")
    })

    test('respects the limit', () => {
        expect(filterChampions(LIST, 'a', 2)).toHaveLength(2)
    })

    test('empty query returns nothing', () => {
        expect(filterChampions(LIST, '   ', 8)).toEqual([])
    })

    test('no match returns empty', () => {
        expect(filterChampions(LIST, 'zzzz', 8)).toEqual([])
    })
})

describe('champion data cache', () => {
    const DAY_MS = 24 * 60 * 60 * 1000
    const realFetch = globalThis.fetch
    let ddragonUp = true
    let requests = 0

    beforeAll(() => {
        vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
        vi.useFakeTimers()
        vi.advanceTimersByTime(1)
        globalThis.fetch = ((input: RequestInfo | URL) => {
            requests++
            if (!ddragonUp)
                return Promise.resolve(
                    new Response('<html>outage</html>', { status: 503 })
                )
            if (requestUrl(input).endsWith('/api/versions.json'))
                return Promise.resolve(Response.json(['15.1.1']))
            return Promise.resolve(
                Response.json({
                    data: {
                        Ahri: {
                            id: 'Ahri',
                            name: 'Ahri',
                            title: 'the Nine-Tailed Fox',
                        },
                    },
                })
            )
        }) as typeof fetch
    })
    afterAll(() => {
        vi.useRealTimers()
        globalThis.fetch = realFetch
    })

    beforeEach(() => {
        clearChampionCache()
        vi.advanceTimersByTime(DAY_MS + 1)
        ddragonUp = true
        requests = 0
    })

    test('is reused for a day, then fetched again', async () => {
        expect(await findChampionBySlug('ahri')).toEqual({
            id: 'Ahri',
            name: 'Ahri',
            title: 'the Nine-Tailed Fox',
        })
        expect(requests).toBe(2)

        vi.advanceTimersByTime(DAY_MS - 1)
        await getChampionList()
        expect(requests).toBe(2)

        vi.advanceTimersByTime(2)
        await getChampionList()
        expect(requests).toBe(4)
    })

    test('concurrent requests after expiry share one fetch', async () => {
        await Promise.all([
            getChampionList(),
            findChampionBySlug('ahri'),
            getChampionList(),
        ])

        expect(requests).toBe(2)
    })

    test('a failed fetch is not kept, so the next request retries it', async () => {
        ddragonUp = false
        await expect(getChampionList()).rejects.toThrow('status 503')

        ddragonUp = true
        expect(await getChampionList()).toHaveLength(1)
    })
})
