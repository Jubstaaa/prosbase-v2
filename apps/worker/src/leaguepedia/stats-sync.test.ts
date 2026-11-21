import { describe, expect, test } from 'bun:test'
import { computeSyncSince, scoreboardRow, scoreboardValues } from './stats-sync.ts'

const cargoLine = (overrides: Record<string, unknown> = {}) =>
    scoreboardRow.parse({
        UniqueLine: 'LCK 2026_Week 1_1_1_Faker',
        PlayerId: 42,
        Link: 'Faker',
        Champion: 'Azir',
        Role: 'Mid',
        Kills: 5,
        Deaths: 1,
        Assists: '7',
        Gold: 14000,
        CS: 300,
        DamageToChampions: 25000,
        VisionScore: 40,
        TeamKills: 20,
        TeamGold: 70000,
        PlayerWin: 'Yes',
        Team: 'T1',
        OverviewPage: 'LCK/2026 Season',
        Tournament: 'LCK 2026',
        GameLength: 31.5,
        PlayedAt: '2026-11-01 10:00:00',
        ...overrides,
    })

describe('scoreboardValues', () => {
    test('maps a Cargo line to a stored row', () => {
        const { values } = scoreboardValues([cargoLine()])

        expect(values).toEqual([
            {
                uniqueLine: 'LCK 2026_Week 1_1_1_Faker',
                playerId: 42,
                playerLink: 'Faker',
                champion: 'Azir',
                role: 'Mid',
                kills: 5,
                deaths: 1,
                assists: 7,
                gold: 14000,
                cs: 300,
                damageToChampions: 25000,
                visionScore: 40,
                teamKills: 20,
                teamGold: 70000,
                win: true,
                team: 'T1',
                overviewPage: 'LCK/2026 Season',
                tournament: 'LCK 2026',
                gameLengthMin: 31.5,
                playedAt: new Date('2026-11-01T10:00:00Z'),
            },
        ])
    })

    test('skips lines without a player or a unique line', () => {
        expect(scoreboardValues([cargoLine({ PlayerId: null }), cargoLine({ UniqueLine: '' })]).values).toEqual([])
    })

    test('reads a missing or empty stat as 0 without calling it malformed', () => {
        const { values, malformed } = scoreboardValues([cargoLine({ Kills: null, Gold: '', CS: undefined })])

        expect(values[0]).toMatchObject({ kills: 0, gold: 0, cs: 0 })
        expect(malformed.size).toBe(0)
    })

    test('reads a missing or empty game length as unknown', () => {
        const { values, malformed } = scoreboardValues([
            cargoLine({ UniqueLine: 'a', GameLength: '' }),
            cargoLine({ UniqueLine: 'b', GameLength: null }),
        ])

        expect(values.map((value) => value.gameLengthMin)).toEqual([null, null])
        expect(malformed.size).toBe(0)
    })

    // Rows are insert-only (ON CONFLICT DO NOTHING), so a line stored with a made-up 0 would
    // keep it forever; left out, a later run that overlaps it can store the corrected line.
    test('leaves out a line whose stat is not a number and names it per field', () => {
        const { values, malformed } = scoreboardValues([
            cargoLine({ UniqueLine: 'bad-kills', Kills: 'n/a', Gold: '14.0k' }),
            cargoLine({ UniqueLine: 'also-bad', Kills: '?' }),
            cargoLine({ UniqueLine: 'fine' }),
        ])

        expect(values.map((value) => value.uniqueLine)).toEqual(['fine'])
        expect(malformed).toEqual(
            new Map([
                ['Kills', ['bad-kills', 'also-bad']],
                ['Gold', ['bad-kills']],
            ]),
        )
    })

    // The game length column is nullable, so a bad value there costs only that field.
    test('stores a non-numeric game length as unknown and keeps the line', () => {
        const { values, malformed } = scoreboardValues([cargoLine({ UniqueLine: 'odd-length', GameLength: 'abc' })])

        expect(values.map((value) => [value.uniqueLine, value.gameLengthMin])).toEqual([['odd-length', null]])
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
        const gapDays = (newest.getTime() - new Date(`${since.replace(' ', 'T')}Z`).getTime()) / 86_400_000
        expect(gapDays).toBe(OVERLAP_DAYS)
    })

    // Regression: a partially backfilled table (earliest row after 2014) used to
    // return null, which forced an unbounded Cargo query that always 503s. The
    // sync then reported "Upserted up to 0 rows" on every run for weeks.
    test('a partially backfilled table still yields an incremental window', () => {
        expect(computeSyncSince('2026-07-08 12:00:00')).not.toBeNull()
    })

    test('accepts Date and string alike', () => {
        expect(computeSyncSince(new Date('2026-07-08T12:00:00Z'))).toBe(computeSyncSince('2026-07-08 12:00:00'))
    })

    test('unparseable input returns null rather than an invalid window', () => {
        expect(computeSyncSince('not-a-date')).toBeNull()
    })

    test('output is a Cargo-compatible timestamp with no T or Z', () => {
        const since = computeSyncSince('2026-07-08 12:00:00')!
        expect(since).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    })
})
