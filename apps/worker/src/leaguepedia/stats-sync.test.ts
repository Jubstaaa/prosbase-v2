import { describe, expect, test } from 'bun:test'

import {
    computeSyncSince,
    scoreboardRow,
    scoreboardValues,
} from './stats-sync.ts'

const cargoLine = (overrides: Record<string, unknown> = {}) =>
    scoreboardRow.parse({
        Assists: '7',
        Champion: 'Azir',
        CS: 300,
        DamageToChampions: 25000,
        Deaths: 1,
        GameLength: 31.5,
        Gold: 14000,
        Kills: 5,
        Link: 'Faker',
        OverviewPage: 'LCK/2026 Season',
        PlayedAt: '2026-11-01 10:00:00',
        PlayerId: 42,
        PlayerWin: 'Yes',
        Role: 'Mid',
        Team: 'T1',
        TeamGold: 70000,
        TeamKills: 20,
        Tournament: 'LCK 2026',
        UniqueLine: 'LCK 2026_Week 1_1_1_Faker',
        VisionScore: 40,
        ...overrides,
    })

describe('scoreboardValues', () => {
    test('maps a Cargo line to a stored row', () => {
        const { values } = scoreboardValues([cargoLine()])

        expect(values).toEqual([
            {
                assists: 7,
                champion: 'Azir',
                cs: 300,
                damageToChampions: 25000,
                deaths: 1,
                gameLengthMin: 31.5,
                gold: 14000,
                kills: 5,
                overviewPage: 'LCK/2026 Season',
                playedAt: new Date('2026-11-01T10:00:00Z'),
                playerId: 42,
                playerLink: 'Faker',
                role: 'Mid',
                team: 'T1',
                teamGold: 70000,
                teamKills: 20,
                tournament: 'LCK 2026',
                uniqueLine: 'LCK 2026_Week 1_1_1_Faker',
                visionScore: 40,
                win: true,
            },
        ])
    })

    test('skips lines without a player or a unique line', () => {
        expect(
            scoreboardValues([
                cargoLine({ PlayerId: null }),
                cargoLine({ UniqueLine: '' }),
            ]).values
        ).toEqual([])
    })

    test('reads a missing or empty stat as 0 without calling it malformed', () => {
        const { malformed, values } = scoreboardValues([
            cargoLine({ CS: undefined, Gold: '', Kills: null }),
        ])

        expect(values[0]).toMatchObject({ cs: 0, gold: 0, kills: 0 })
        expect(malformed.size).toBe(0)
    })

    test('reads a missing or empty game length as unknown', () => {
        const { malformed, values } = scoreboardValues([
            cargoLine({ GameLength: '', UniqueLine: 'a' }),
            cargoLine({ GameLength: null, UniqueLine: 'b' }),
        ])

        expect(values.map(value => value.gameLengthMin)).toEqual([null, null])
        expect(malformed.size).toBe(0)
    })

    test('leaves out a line whose stat is not a number and names it per field', () => {
        const { malformed, values } = scoreboardValues([
            cargoLine({ Gold: '14.0k', Kills: 'n/a', UniqueLine: 'bad-kills' }),
            cargoLine({ Kills: '?', UniqueLine: 'also-bad' }),
            cargoLine({ UniqueLine: 'fine' }),
        ])

        expect(values.map(value => value.uniqueLine)).toEqual(['fine'])
        expect(malformed).toEqual(
            new Map([
                ['Gold', ['bad-kills']],
                ['Kills', ['bad-kills', 'also-bad']],
            ])
        )
    })

    test('stores a non-numeric game length as unknown and keeps the line', () => {
        const { malformed, values } = scoreboardValues([
            cargoLine({ GameLength: 'abc', UniqueLine: 'odd-length' }),
        ])

        expect(
            values.map(value => [value.uniqueLine, value.gameLengthMin])
        ).toEqual([['odd-length', null]])
        expect(malformed).toEqual(new Map([['GameLength', ['odd-length']]]))
    })
})

const OVERLAP_DAYS = 3

describe('computeSyncSince', () => {
    test('empty table returns null: there is nothing to derive a window from', () => {
        expect(computeSyncSince(null)).toBeNull()
        expect(computeSyncSince(undefined)).toBeNull()
    })

    test('derives a bounded window from the newest stored row', () => {
        const since = computeSyncSince('2026-07-08 12:00:00')
        expect(since).toBe('2026-07-05 12:00:00')
    })

    test('overlaps by three days so late-corrected rows are re-fetched', () => {
        const newest = new Date('2026-08-03T00:00:00Z')
        const since = computeSyncSince(newest)!
        const gapDays =
            (newest.getTime() -
                new Date(`${since.replace(' ', 'T')}Z`).getTime()) /
            86_400_000
        expect(gapDays).toBe(OVERLAP_DAYS)
    })

    test('a partially backfilled table still yields an incremental window', () => {
        expect(computeSyncSince('2026-07-08 12:00:00')).not.toBeNull()
    })

    test('accepts Date and string alike', () => {
        expect(computeSyncSince(new Date('2026-07-08T12:00:00Z'))).toBe(
            computeSyncSince('2026-07-08 12:00:00')
        )
    })

    test('unparseable input returns null rather than an invalid window', () => {
        expect(computeSyncSince('not-a-date')).toBeNull()
    })

    test('output is a Cargo-compatible timestamp with no T or Z', () => {
        const since = computeSyncSince('2026-07-08 12:00:00')!
        expect(since).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    })
})
