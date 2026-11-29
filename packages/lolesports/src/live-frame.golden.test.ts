import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'

import type {
    RawDetails,
    RawDetailsParticipant,
    RawWindow,
    RawWindowParticipant,
} from './raw-schemas.ts'

import { buildSnapshot } from './live-frame.ts'

const ROLES = ['support', 'top', 'bottom', 'jungle', 'mid', 'flex']
const CODES = new Map([
    ['blue', 'GL'],
    ['red', 'MKF'],
])

function canonical(value: unknown) {
    return JSON.stringify(value, (_, v: unknown) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(
                  Object.entries(v).sort(([a], [b]) => a.localeCompare(b))
              )
            : v
    )
}

function lcg(seed: number) {
    let state = seed
    return () => {
        state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296
        return state / 4_294_967_296
    }
}

function maybe<T>(random: () => number, value: T): T | undefined {
    return random() < 0.6 ? value : undefined
}

function scenario(seed: number) {
    const random = lcg(seed)
    const metaOf = (teamId: string, offset: number, code: string) => ({
        esportsTeamId: teamId,
        participantMetadata: Array.from({ length: 6 }, (_, i) => ({
            championId: maybe(random, `Champ${offset + i}`),
            esportsPlayerId: maybe(random, `p${offset + i}`),
            participantId: maybe(random, offset + i + 1),
            role: maybe(random, ROLES[Math.floor(random() * ROLES.length)]),
            summonerName: maybe(
                random,
                `${random() < 0.5 ? code : 'Other'} Name${offset + i}`
            ),
        })),
    })
    const live = (offset: number): RawWindowParticipant[] =>
        Array.from({ length: 6 }, (_, i) => {
            const part: RawWindowParticipant = {}
            const id = maybe(random, offset + i + 1)
            if (id !== undefined) part.participantId = id
            const fields = [
                'assists',
                'creepScore',
                'currentHealth',
                'deaths',
                'kills',
                'level',
                'maxHealth',
                'totalGold',
            ] as const
            for (const f of fields) {
                const v = maybe(random, Math.floor(random() * 300))
                if (v !== undefined) part[f] = v
            }
            return part
        })
    const detail = (offset: number): RawDetailsParticipant[] =>
        Array.from({ length: 6 }, (_, i) => {
            const part: RawDetailsParticipant = {}
            const id = maybe(random, offset + i + 1)
            if (id !== undefined) part.participantId = id
            const fields = [
                'assists',
                'championDamageShare',
                'creepScore',
                'deaths',
                'killParticipation',
                'kills',
                'level',
                'totalGoldEarned',
                'wardsPlaced',
            ] as const
            for (const f of fields) {
                const v = maybe(random, Math.floor(random() * 300) / 7)
                if (v !== undefined) part[f] = v
            }
            const items = maybe(random, [0, 3001, 0, 3157, 1055])
            if (items) part.items = items
            return part
        })
    const window: RawWindow = {
        frames: [
            {
                blueTeam: { participants: live(0), totalGold: 5 },
                gameState: 'in_game',
                redTeam: { participants: live(6), totalKills: 2 },
                rfc460Timestamp: '2026-10-13T16:10:00.000Z',
            },
        ],
        gameMetadata: {
            blueTeamMetadata: metaOf('blue', 0, 'GL'),
            patchVersion: '16.1',
            redTeamMetadata: metaOf('red', 6, 'MKF'),
        },
    }
    const details: RawDetails = {
        frames: [
            {
                participants: [...detail(0), ...detail(6)],
                rfc460Timestamp: '2026-10-13T16:10:00.000Z',
            },
        ],
    }
    return { details, window }
}

const GOLDEN: Record<number, string> = {
    1: '92908a4c6da585e9',
    2: 'e8226cfe181b6a25',
    3: 'a8c24e1a4c7f9138',
    4: '16370ab3d96d674f',
    5: 'd9f8aba7dba115b0',
    6: '8636625af1576d10',
    7: 'f77ac9f2549ecf91',
    8: '5f6d7b1ea3f6e484',
    9: '5b95e2b098e693f2',
    10: '4808cf64874c84a1',
}

describe('buildSnapshot golden', () => {
    test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('scenario %d', seed => {
        const { details, window } = scenario(seed)
        const withDetails = buildSnapshot(window, details, CODES)
        const withoutDetails = buildSnapshot(window, null, CODES)
        const hash = createHash('sha256')
            .update(canonical([withDetails, withoutDetails]))
            .digest('hex')
            .slice(0, 16)
        expect(GOLDEN[seed]).toBe(hash)
    })
})
