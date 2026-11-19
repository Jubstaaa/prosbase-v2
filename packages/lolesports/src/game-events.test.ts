import { describe, expect, test } from 'bun:test'
import { advanceGameEvents, startGameEvents } from './game-events.ts'
import type { RawWindow, RawWindowFrame, RawWindowParticipant, RawWindowTeam } from './raw-schemas.ts'

const START = Date.parse('2026-10-13T16:00:00.000Z')
const TEAM_CODES = new Map([
    ['blue-team', 'GL'],
    ['red-team', 'MKF'],
])

interface PlayerState {
    kills?: number
    deaths?: number
    hp?: number
}

function team(offset: number, players: PlayerState[], extra: Partial<RawWindowTeam> = {}): RawWindowTeam {
    const participants: RawWindowParticipant[] = Array.from({ length: 5 }, (_, i) => ({
        participantId: offset + i + 1,
        kills: players[i]?.kills ?? 0,
        deaths: players[i]?.deaths ?? 0,
        currentHealth: players[i]?.hp ?? 500,
        maxHealth: 500,
    }))
    const totalKills = participants.reduce((sum, p) => sum + (p.kills ?? 0), 0)
    return { totalKills, towers: 0, inhibitors: 0, barons: 0, dragons: [], ...extra, participants }
}

function frame(seconds: number, blue: RawWindowTeam, red: RawWindowTeam, gameState = 'in_game'): RawWindowFrame {
    return { rfc460Timestamp: new Date(START + seconds * 1000).toISOString(), gameState, blueTeam: blue, redTeam: red }
}

function windowOf(...frames: RawWindowFrame[]): RawWindow {
    const meta = (teamId: string, offset: number, code: string) => ({
        esportsTeamId: teamId,
        participantMetadata: Array.from({ length: 5 }, (_, i) => ({
            participantId: offset + i + 1,
            summonerName: `${code} P${offset + i + 1}`,
            championId: `Champ${offset + i + 1}`,
        })),
    })
    return { gameMetadata: { blueTeamMetadata: meta('blue-team', 0, 'GL'), redTeamMetadata: meta('red-team', 5, 'MKF') }, frames }
}

const quiet = () => frame(0, team(0, []), team(5, []))

describe('advanceGameEvents', () => {
    test('pairs a killer with the enemy who died in the same frame and marks first blood', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const { events } = advanceGameEvents(
            cursor,
            windowOf(frame(200, team(0, [{}, { kills: 1 }]), team(5, [{}, {}, { deaths: 1 }]))),
            TEAM_CODES,
        )
        expect(events).toEqual([
            {
                id: 1,
                type: 'kill',
                side: 'blue',
                gameSeconds: 200,
                killers: [{ name: 'P2', champion: 'Champ2' }],
                victims: [{ name: 'P8', champion: 'Champ8' }],
                isFirstBlood: true,
            },
        ])
    })

    test('calls a double kill when the second kill lands within ten seconds', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const { events } = advanceGameEvents(
            cursor,
            windowOf(
                frame(300, team(0, [{ kills: 1 }]), team(5, [{ deaths: 1 }])),
                frame(306, team(0, [{ kills: 2 }]), team(5, [{ deaths: 1 }, { deaths: 1 }])),
                frame(330, team(0, [{ kills: 3 }]), team(5, [{ deaths: 1 }, { deaths: 1 }, { deaths: 1 }])),
            ),
            TEAM_CODES,
        )
        const multikills = events.filter((event) => event.type === 'multikill')
        expect(multikills).toEqual([
            { id: 3, type: 'multikill', side: 'blue', gameSeconds: 306, killers: [{ name: 'P1', champion: 'Champ1' }], multikill: 2 },
        ])
        expect(events.filter((event) => event.isFirstBlood).length).toBe(1)
    })

    test('announces an ace once when every enemy is dead', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const dead = Array.from({ length: 5 }, () => ({ hp: 0 }))
        const { events } = advanceGameEvents(
            cursor,
            windowOf(frame(900, team(0, []), team(5, dead)), frame(901, team(0, []), team(5, dead))),
            TEAM_CODES,
        )
        expect(events.map((event) => [event.type, event.side])).toEqual([['ace', 'blue']])
    })

    test('reports each new dragon with its type and leaves out paused time', () => {
        const cursor = startGameEvents(new Date(START).toISOString(), quiet())
        const { events } = advanceGameEvents(
            cursor,
            windowOf(
                frame(600, team(0, []), team(5, []), 'paused'),
                frame(660, team(0, []), team(5, [])),
                frame(700, team(0, []), team(5, [], { dragons: ['ocean'], towers: 1 })),
            ),
            TEAM_CODES,
        )
        expect(events.map((event) => [event.type, event.side, event.dragon, event.gameSeconds])).toEqual([
            ['tower', 'red', undefined, 640],
            ['dragon', 'red', 'ocean', 640],
        ])
    })
})
