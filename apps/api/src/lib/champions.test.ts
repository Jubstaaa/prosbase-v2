import { describe, expect, test } from 'bun:test'
import { filterChampions, isChampionVariant, type ChampionEntry } from './champions.ts'

const LIST: ChampionEntry[] = [
    { id: 'Ahri', name: 'Ahri', title: 'the Nine-Tailed Fox' },
    { id: 'Akali', name: 'Akali', title: 'the Rogue Assassin' },
    { id: 'Akshan', name: 'Akshan', title: 'the Rogue Sentinel' },
    { id: 'DrMundo', name: 'Dr. Mundo', title: 'the Madman of Zaun' },
    { id: 'Kaisa', name: "Kai'Sa", title: 'Daughter of the Void' },
    { id: 'LeeSin', name: 'Lee Sin', title: 'the Blind Monk' },
]

describe('isChampionVariant', () => {
    test('flags ddragon cosmetic variants', () => {
        expect(isChampionVariant('Jade_Ahri')).toBe(true)
        expect(isChampionVariant('Jade_LeeSin')).toBe(true)
    })

    test('leaves real champion ids alone', () => {
        for (const id of ['Ahri', 'DrMundo', 'LeeSin', 'MonkeyKing', 'KogMaw', 'AurelionSol', 'Nunu']) {
            expect(isChampionVariant(id)).toBe(false)
        }
    })
})

describe('filterChampions', () => {
    test('matches by prefix', () => {
        const result = filterChampions(LIST, 'ak', 8)
        expect(result.map((c) => c.name)).toEqual(['Akali', 'Akshan'])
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
        expect(result.map((c) => c.name)).toEqual(['Lee Sin'])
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
