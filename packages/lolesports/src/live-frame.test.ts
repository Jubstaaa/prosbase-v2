import { describe, expect, test } from 'bun:test'

import completedDetails from './fixtures/details-completed-last.json'
import completedWindow from './fixtures/window-completed-last.json'
import liveFirstWindow from './fixtures/window-live-first.json'
import {
    buildSnapshot,
    inferBlueWon,
    isSettledFrame,
    roundedIso,
    stripTeamCode,
} from './live-frame.ts'

const codes = new Map([
    ['98767991853197861', 'T1'],
    ['99566404579461230', 'KT'],
])

describe('roundedIso', () => {
    test('floors to a 10 second boundary', () => {
        expect(roundedIso(Date.parse('2026-10-11T12:34:57.812Z'))).toBe(
            '2026-10-11T12:34:50.000Z'
        )
    })
})

describe('stripTeamCode', () => {
    test('handles spaced and LPL-style unspaced prefixes', () => {
        expect(stripTeamCode('T1 Faker', 'T1')).toBe('Faker')
        expect(stripTeamCode('BLGBin', 'BLG')).toBe('Bin')
        expect(stripTeamCode('TESJackeyLove', 'TES')).toBe('JackeyLove')
    })

    test('falls back to the first word when the code is unknown', () => {
        expect(stripTeamCode('TLAW CoreJJ', undefined)).toBe('CoreJJ')
        expect(stripTeamCode('Solo', undefined)).toBe('Solo')
    })
})

describe('buildSnapshot', () => {
    test('merges the window frame with per-player details', () => {
        const snapshot = buildSnapshot(
            completedWindow,
            completedDetails,
            codes
        )!
        expect(snapshot.hasStats).toBe(true)
        expect(snapshot.frameState).toBe('finished')
        expect(snapshot.blue.players.map(player => player.role)).toEqual([
            'top',
            'jungle',
            'mid',
            'bottom',
            'support',
        ])

        const player = snapshot.blue.players[0]!
        expect(player.name).not.toContain('T1 ')
        expect(player.cs).toBeGreaterThan(0)
        expect(player.items.length).toBeGreaterThan(0)
        expect(player.items.every(item => item > 0)).toBe(true)
        expect(player.damageShare).not.toBeNull()
        expect(snapshot.blue.gold + snapshot.red.gold).toBeGreaterThan(50_000)
    })

    test('a stats-disabled game still yields the lineup without numbers', () => {
        const snapshot = buildSnapshot(
            liveFirstWindow,
            null,
            new Map([['x', 'SGW']]),
            false
        )!
        expect(snapshot.hasStats).toBe(false)
        expect(snapshot.frameState).toBeNull()
        expect(snapshot.blue.players).toHaveLength(5)
        expect(snapshot.blue.players[0]!.champion).toBe('Jayce')
        expect(snapshot.blue.gold).toBe(0)
    })

    test('returns null without team metadata', () => {
        expect(buildSnapshot({ frames: [] }, null, codes)).toBeNull()
    })
})

describe('isSettledFrame', () => {
    const now = Date.parse('2026-10-11T12:00:00Z')

    test('a finished frame is settled', () => {
        expect(isSettledFrame('finished', '2026-10-11T11:59:00Z', now)).toBe(
            true
        )
    })

    test('an in_game frame the feed stopped advancing long ago is settled', () => {
        expect(isSettledFrame('in_game', '2025-11-09T12:08:26Z', now)).toBe(
            true
        )
    })

    test('a recent in_game frame is still moving', () => {
        expect(isSettledFrame('in_game', '2026-10-11T11:58:00Z', now)).toBe(
            false
        )
        expect(isSettledFrame('in_game', null, now)).toBe(false)
    })
})

describe('inferBlueWon', () => {
    const side = (towers: number, inhibitors: number) => ({
        barons: 0,
        dragons: [],
        gold: 0,
        inhibitors,
        kills: 0,
        towers,
    })

    test('the side deeper into the enemy base won', () => {
        expect(inferBlueWon(side(9, 2), side(3, 0))).toBe(true)
        expect(inferBlueWon(side(4, 0), side(8, 1))).toBe(false)
    })
})
