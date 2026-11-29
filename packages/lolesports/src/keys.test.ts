import type { EsportsGameSnapshot } from '@prosbase/shared/esports'

import { describe, expect, test } from 'bun:test'
import { z } from 'zod'

import completedDetails from './fixtures/details-completed-last.json'
import completedWindow from './fixtures/window-completed-last.json'
import {
    gameSnapshotSchema,
    goldTimelineSchema,
    type JsonStore,
    leagueTournamentsSchema,
    liveGameRefSchema,
    readValidJson,
} from './keys.ts'
import { buildSnapshot } from './live-frame.ts'

function store(value: null | string): JsonStore {
    return {
        get: () => Promise.resolve(value),
        set: () => Promise.resolve('OK'),
    }
}

const refs = z.array(liveGameRefSchema)

describe('readValidJson', () => {
    test('returns a stored value that matches its schema', async () => {
        const stored = [
            { gameId: 'g1', matchId: 'm1', teamCodes: { t1: 'T1' } },
        ]
        expect(
            await readValidJson(store(JSON.stringify(stored)), 'k', refs)
        ).toEqual(stored)
    })

    test('reads a missing key as null', async () => {
        expect(await readValidJson(store(null), 'k', refs)).toBeNull()
    })

    test('reads a value that does not match its schema as missing', async () => {
        expect(
            await readValidJson(
                store(JSON.stringify([{ gameId: 1 }])),
                'k',
                refs
            )
        ).toBeNull()
    })

    test('reads a value that is not JSON as missing', async () => {
        expect(await readValidJson(store('{oops'), 'k', refs)).toBeNull()
    })
})

const side = (teamId: string) => ({
    barons: 0,
    dragons: [],
    gold: 0,
    inhibitors: 0,
    kills: 0,
    players: [],
    teamId,
    towers: 0,
})

describe('stored esports values', () => {
    test('a live snapshot', () => {
        const snapshot: EsportsGameSnapshot = {
            blue: side('b'),
            frameState: 'in_game',
            frameTime: null,
            hasStats: true,
            patch: '16.22',
            red: side('r'),
        }
        expect(gameSnapshotSchema.parse(snapshot)).toEqual(snapshot)
        expect(
            gameSnapshotSchema.safeParse({ ...snapshot, frameState: 'over' })
                .success
        ).toBe(false)
    })

    test('a snapshot the worker builds from recorded feed frames, player lines included', () => {
        const snapshot = buildSnapshot(
            completedWindow,
            completedDetails,
            new Map()
        )!

        expect(snapshot.blue.players.length).toBeGreaterThan(0)
        const stored = JSON.stringify(snapshot)

        expect(gameSnapshotSchema.parse(JSON.parse(stored))).toEqual(snapshot)
    })

    test('a gold timeline', () => {
        const timeline = {
            complete: true,
            points: [{ blue: 2500, minute: 1, red: 2400 }],
        }
        expect(goldTimelineSchema.parse(timeline)).toEqual(timeline)
        expect(
            goldTimelineSchema.safeParse({
                complete: true,
                points: [{ minute: '1' }],
            }).success
        ).toBe(false)
    })

    test('the tournament catalog', () => {
        const entry = {
            league: { image: null, name: 'LCK', slug: 'lck' },
            prosbaseSlugs: ['lck'],
            tournaments: [
                {
                    endDate: '2026-08-01',
                    id: '1',
                    label: 'LCK 2026',
                    slug: 'lck_2026',
                    startDate: '2026-01-01',
                },
            ],
        }
        expect(leagueTournamentsSchema.parse(entry)).toEqual(entry)
        expect(
            leagueTournamentsSchema.safeParse({ ...entry, tournaments: null })
                .success
        ).toBe(false)
    })
})
