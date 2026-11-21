import { describe, expect, test } from 'bun:test'
import {
    gameSnapshotSchema,
    goldTimelineSchema,
    leagueTournamentsSchema,
    liveGameRefSchema,
    readValidJson,
    type JsonStore,
} from './keys.ts'
import { z } from 'zod'
import type { EsportsGameSnapshot } from '@prosbase/shared'
import { buildSnapshot } from './live-frame.ts'
import completedDetails from './fixtures/details-completed-last.json'
import completedWindow from './fixtures/window-completed-last.json'

function store(value: string | null): JsonStore {
    return { get: () => Promise.resolve(value), set: () => Promise.resolve('OK') }
}

const refs = z.array(liveGameRefSchema)

describe('readValidJson', () => {
    test('returns a stored value that matches its schema', async () => {
        const stored = [{ gameId: 'g1', matchId: 'm1', teamCodes: { t1: 'T1' } }]
        expect(await readValidJson(store(JSON.stringify(stored)), 'k', refs)).toEqual(stored)
    })

    test('reads a missing key as null', async () => {
        expect(await readValidJson(store(null), 'k', refs)).toBeNull()
    })

    test('reads a value that does not match its schema as missing', async () => {
        expect(await readValidJson(store(JSON.stringify([{ gameId: 1 }])), 'k', refs)).toBeNull()
    })

    test('reads a value that is not JSON as missing', async () => {
        expect(await readValidJson(store('{oops'), 'k', refs)).toBeNull()
    })
})

const side = (teamId: string) => ({ teamId, gold: 0, kills: 0, towers: 0, inhibitors: 0, barons: 0, dragons: [], players: [] })

// The API reads these keys back through the schemas, so a value the worker writes must pass.
describe('stored esports values', () => {
    test('a live snapshot', () => {
        const snapshot: EsportsGameSnapshot = {
            hasStats: true,
            frameState: 'in_game',
            frameTime: null,
            patch: '16.22',
            blue: side('b'),
            red: side('r'),
        }
        expect(gameSnapshotSchema.parse(snapshot)).toEqual(snapshot)
        expect(gameSnapshotSchema.safeParse({ ...snapshot, frameState: 'over' }).success).toBe(false)
    })

    // Built from recorded feed frames, so every player line field the worker writes is covered.
    test('a snapshot the worker builds from recorded feed frames, player lines included', () => {
        const snapshot = buildSnapshot(completedWindow, completedDetails, new Map())!

        expect(snapshot.blue.players.length).toBeGreaterThan(0)
        expect(gameSnapshotSchema.parse(JSON.parse(JSON.stringify(snapshot)))).toEqual(snapshot)
    })

    test('a gold timeline', () => {
        const timeline = { points: [{ minute: 1, blue: 2500, red: 2400 }], complete: true }
        expect(goldTimelineSchema.parse(timeline)).toEqual(timeline)
        expect(goldTimelineSchema.safeParse({ points: [{ minute: '1' }], complete: true }).success).toBe(false)
    })

    test('the tournament catalog', () => {
        const entry = {
            league: { slug: 'lck', name: 'LCK', image: null },
            prosbaseSlugs: ['lck'],
            tournaments: [{ id: '1', slug: 'lck_2026', label: 'LCK 2026', startDate: '2026-01-01', endDate: '2026-08-01' }],
        }
        expect(leagueTournamentsSchema.parse(entry)).toEqual(entry)
        expect(leagueTournamentsSchema.safeParse({ ...entry, tournaments: null }).success).toBe(false)
    })
})
