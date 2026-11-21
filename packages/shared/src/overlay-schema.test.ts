import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { overlayProPlayerShape, overlayStateSchema } from './overlay-schema.ts'

const PRO = {
    rosterName: 'Faker',
    slug: 'faker',
    role: 'mid',
    photo: null,
    nationalities: ['KR'],
    championId: 7,
    teamId: 100,
    gameName: 'Hide on bush',
    tagLine: 'KR1',
    rank: 'CHALLENGER I',
    leaguePoints: 1200,
}

describe('overlayStateSchema', () => {
    test('drops the spectator encryption key the desktop forwards with an active game', () => {
        const parsed = overlayStateSchema.parse({
            mode: 'poll',
            poll: { status: 'idle', options: [], totalVotes: 0 },
            activeGames: [{ gameId: 1, platformId: 'KR', gameLength: 300, encryptionKey: 'secret', proPlayers: [PRO] }],
        })

        expect(parsed.mode === 'poll' && parsed.activeGames?.[0]).not.toHaveProperty('encryptionKey')
    })

    test('rejects a spectating target without a riot id', () => {
        expect(overlayStateSchema.safeParse({ mode: 'spectating', region: 'kr', gameName: '', tagLine: 'KR1' }).success).toBe(false)
    })
})

describe('overlayProPlayerShape', () => {
    test('lets a strict consumer refuse fields the overlay does not know', () => {
        const strict = z.strictObject(overlayProPlayerShape)

        expect(strict.safeParse(PRO).success).toBe(true)
        expect(strict.safeParse({ ...PRO, puuid: 'x' }).success).toBe(false)
    })
})
