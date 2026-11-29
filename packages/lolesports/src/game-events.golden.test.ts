import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'

import type {
    RawWindow,
    RawWindowFrame,
    RawWindowParticipant,
    RawWindowTeam,
} from './raw-schemas.ts'

import {
    advanceGameEvents,
    type GameEventCursor,
    startGameEvents,
} from './game-events.ts'

const START = Date.parse('2026-10-13T16:00:00.000Z')
const TEAM_CODES = new Map([
    ['blue-team', 'GL'],
    ['red-team', 'MKF'],
])

interface Sim {
    barons: number
    dragons: string[]
    inhibitors: number
    players: { dead: boolean; deaths: number; kills: number }[]
    towers: number
}

function lcg(seed: number) {
    let state = seed
    return () => {
        state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
        return state / 4_294_967_296
    }
}

function simTeam(): Sim {
    return {
        barons: 0,
        dragons: [],
        inhibitors: 0,
        players: Array.from({ length: 5 }, () => ({
            dead: false,
            deaths: 0,
            kills: 0,
        })),
        towers: 0,
    }
}

function toRaw(sim: Sim, offset: number): RawWindowTeam {
    const participants: RawWindowParticipant[] = sim.players.map((p, i) => ({
        currentHealth: p.dead ? 0 : 500,
        deaths: p.deaths,
        kills: p.kills,
        maxHealth: 500,
        participantId: offset + i + 1,
    }))
    return {
        barons: sim.barons,
        dragons: [...sim.dragons],
        inhibitors: sim.inhibitors,
        participants,
        totalKills: sim.players.reduce((sum, p) => sum + p.kills, 0),
        towers: sim.towers,
    }
}

function windowOf(frames: RawWindowFrame[]): RawWindow {
    const meta = (teamId: string, offset: number, code: string) => ({
        esportsTeamId: teamId,
        participantMetadata: Array.from({ length: 5 }, (_, i) => ({
            championId: `Champ${offset + i + 1}`,
            participantId: offset + i + 1,
            summonerName: `${code} P${offset + i + 1}`,
        })),
    })
    return {
        frames,
        gameMetadata: {
            blueTeamMetadata: meta('blue-team', 0, 'GL'),
            redTeamMetadata: meta('red-team', 5, 'MKF'),
        },
    }
}

const DRAGONS = ['infernal', 'ocean', 'cloud', 'mountain', 'hextech']

type SimTeam = ReturnType<typeof simTeam>

function advanceTeam(
    random: () => number,
    own: SimTeam,
    foe: SimTeam,
    frameNumber: number
) {
    while (random() < 0.35) {
        const killer = own.players[Math.floor(random() * 5)]
        const victim = foe.players[Math.floor(random() * 5)]
        if (killer && victim) {
            killer.kills++
            victim.deaths++
        }
    }
    for (const p of own.players) p.dead = random() < 0.2
    if (random() < 0.08) own.towers++
    if (random() < 0.03) own.inhibitors++
    if (random() < 0.04) own.dragons.push(DRAGONS[frameNumber % 5] ?? 'ocean')
    if (random() < 0.02) own.barons++
}

function digest(result: ReturnType<typeof replay>) {
    const types: Record<string, number> = {}
    for (const event of result.events)
        types[event.type] = (types[event.type] ?? 0) + 1
    return {
        hash: createHash('sha256')
            .update(JSON.stringify(result))
            .digest('hex')
            .slice(0, 16),
        total: result.events.length,
        types,
    }
}

function replay(frames: RawWindowFrame[], batch: number) {
    const [first, ...rest] = frames
    if (!first) throw new Error('no frames')
    let cursor: GameEventCursor = startGameEvents(
        new Date(START).toISOString(),
        { ...first, rfc460Timestamp: new Date(START).toISOString() }
    )
    const events = []
    for (let i = 0; i < rest.length; i += batch) {
        const result = advanceGameEvents(
            cursor,
            windowOf(rest.slice(i, i + batch)),
            TEAM_CODES
        )
        cursor = result.cursor
        events.push(...result.events)
    }
    return { cursor, events }
}

function simulate(seed: number, frameCount: number, stepSeconds: number) {
    const random = lcg(seed)
    const blue = simTeam()
    const red = simTeam()
    const frames: RawWindowFrame[] = []
    for (let n = 1; n <= frameCount; n++) {
        advanceTeam(random, blue, red, n)
        advanceTeam(random, red, blue, n)
        if (n === frameCount - 2) {
            for (const p of red.players) p.dead = true
            for (const p of blue.players) p.dead = true
        }
        frames.push({
            blueTeam: toRaw(blue, 0),
            gameState: n % 17 === 0 ? 'paused' : 'in_game',
            redTeam: toRaw(red, 5),
            rfc460Timestamp: new Date(
                START + n * stepSeconds * 1000
            ).toISOString(),
        })
    }
    return frames
}

const GOLDEN: Record<
    string,
    { hash: string; name: string; total: number; types: Record<string, number> }
> = {
    GOLDEN_1: {
        hash: '1ebd3bfb07f9fa84',
        name: 'GOLDEN_1',
        total: 182,
        types: {
            ace: 2,
            baron: 7,
            dragon: 8,
            inhibitor: 9,
            kill: 84,
            multikill: 52,
            tower: 20,
        },
    },
    GOLDEN_7: {
        hash: '39027c27447cb755',
        name: 'GOLDEN_7',
        total: 246,
        types: {
            ace: 3,
            baron: 3,
            dragon: 17,
            inhibitor: 15,
            kill: 125,
            multikill: 51,
            tower: 32,
        },
    },
    GOLDEN_42: {
        hash: 'ea93f769401d9c51',
        name: 'GOLDEN_42',
        total: 154,
        types: {
            ace: 2,
            baron: 5,
            dragon: 10,
            inhibitor: 3,
            kill: 97,
            multikill: 12,
            tower: 25,
        },
    },
    GOLDEN_2026: {
        hash: '180956f64614980c',
        name: 'GOLDEN_2026',
        total: 412,
        types: {
            ace: 2,
            baron: 14,
            dragon: 31,
            inhibitor: 16,
            kill: 228,
            multikill: 73,
            tower: 48,
        },
    },
}

describe('advanceGameEvents golden replays', () => {
    test.each([
        [1, 120, 2, 1, 'GOLDEN_1'],
        [7, 200, 5, 3, 'GOLDEN_7'],
        [42, 150, 11, 1, 'GOLDEN_42'],
        [2026, 300, 1, 10, 'GOLDEN_2026'],
    ])(
        'seed %d: %d frames every %ds in batches of %d',
        (seed, count, step, batch, name) => {
            const result = digest(replay(simulate(seed, count, step), batch))
            expect(GOLDEN[name]).toEqual({ name, ...result })
        }
    )

    test('batching does not change the events', () => {
        const frames = simulate(99, 120, 3)
        expect(replay(frames, 1)).toEqual(replay(frames, 7))
    })
})
