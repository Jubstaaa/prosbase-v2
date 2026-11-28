import { describe, expect, test } from 'bun:test'

import type {
    RawWindow,
    RawWindowFrame,
    RawWindowParticipant,
    RawWindowTeam,
} from './raw-schemas.ts'

import { advanceGameEvents, startGameEvents } from './game-events.ts'

const START = Date.parse('2026-10-13T16:00:00.000Z')
const TEAM_CODES = new Map([
    ['blue-team', 'GL'],
    ['red-team', 'MKF'],
])

interface PlayerState {
    deaths?: number
    hp?: number
    kills?: number
}

function frame(
    seconds: number,
    blue: RawWindowTeam,
    red: RawWindowTeam,
    gameState = 'in_game'
): RawWindowFrame {
    return {
        blueTeam: blue,
        gameState,
        redTeam: red,
        rfc460Timestamp: new Date(START + seconds * 1000).toISOString(),
    }
}

function team(
    offset: number,
    players: PlayerState[],
    extra: Partial<RawWindowTeam> = {}
): RawWindowTeam {
    const participants: RawWindowParticipant[] = Array.from(
        { length: 5 },
        (_, i) => ({
            currentHealth: players[i]?.hp ?? 500,
            deaths: players[i]?.deaths ?? 0,
            kills: players[i]?.kills ?? 0,
            maxHealth: 500,
            participantId: offset + i + 1,
        })
    )
    const totalKills = participants.reduce((sum, p) => sum + (p.kills ?? 0), 0)
    return {
        barons: 0,
        dragons: [],
        inhibitors: 0,
        totalKills,
        towers: 0,
        ...extra,
        participants,
    }
}

function windowOf(...frames: RawWindowFrame[]): RawWindow {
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

const quiet = () => frame(0, team(0, []), team(5, []))

describe('advanceGameEvents', () => {
    test('pairs a killer with the enemy who died in the same frame and marks first blood', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const { events } = advanceGameEvents(
            cursor,
            windowOf(
                frame(
                    200,
                    team(0, [{}, { kills: 1 }]),
                    team(5, [{}, {}, { deaths: 1 }])
                )
            ),
            TEAM_CODES
        )
        expect(events).toEqual([
            {
                gameSeconds: 200,
                id: 1,
                isFirstBlood: true,
                killers: [{ champion: 'Champ2', name: 'P2' }],
                side: 'blue',
                type: 'kill',
                victims: [{ champion: 'Champ8', name: 'P8' }],
            },
        ])
    })

    test('calls a double kill when the second kill lands within ten seconds', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const { events } = advanceGameEvents(
            cursor,
            windowOf(
                frame(300, team(0, [{ kills: 1 }]), team(5, [{ deaths: 1 }])),
                frame(
                    306,
                    team(0, [{ kills: 2 }]),
                    team(5, [{ deaths: 1 }, { deaths: 1 }])
                ),
                frame(
                    330,
                    team(0, [{ kills: 3 }]),
                    team(5, [{ deaths: 1 }, { deaths: 1 }, { deaths: 1 }])
                )
            ),
            TEAM_CODES
        )
        const multikills = events.filter(event => event.type === 'multikill')
        expect(multikills).toEqual([
            {
                gameSeconds: 306,
                id: 3,
                killers: [{ champion: 'Champ1', name: 'P1' }],
                multikill: 2,
                side: 'blue',
                type: 'multikill',
            },
        ])
        expect(events.filter(event => event.isFirstBlood).length).toBe(1)
    })

    test('announces an ace once when every enemy is dead', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const dead = Array.from({ length: 5 }, () => ({ hp: 0 }))
        const { events } = advanceGameEvents(
            cursor,
            windowOf(
                frame(900, team(0, []), team(5, dead)),
                frame(901, team(0, []), team(5, dead))
            ),
            TEAM_CODES
        )
        expect(events.map(event => [event.type, event.side])).toEqual([
            ['ace', 'blue'],
        ])
    })

    test('reports each new dragon with its type and leaves out paused time', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const { events } = advanceGameEvents(
            cursor,
            windowOf(
                frame(600, team(0, []), team(5, []), 'paused'),
                frame(660, team(0, []), team(5, [])),
                frame(
                    700,
                    team(0, []),
                    team(5, [], { dragons: ['ocean'], towers: 1 })
                )
            ),
            TEAM_CODES
        )
        expect(
            events.map(event => [
                event.type,
                event.side,
                event.dragon,
                event.gameSeconds,
            ])
        ).toEqual([
            ['tower', 'red', undefined, 640],
            ['dragon', 'red', 'ocean', 640],
        ])
    })
})
