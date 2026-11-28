import { describe, expect, test } from 'bun:test'
import { z } from 'zod'

import { overlayProPlayerShape, overlayStateSchema } from './overlay-schema.ts'

const PRO = {
    championId: 7,
    gameName: 'Hide on bush',
    leaguePoints: 1200,
    nationalities: ['KR'],
    photo: null,
    rank: 'CHALLENGER I',
    role: 'mid',
    rosterName: 'Faker',
    slug: 'faker',
    tagLine: 'KR1',
    teamId: 100,
}

describe('overlayStateSchema', () => {
    test('drops the spectator encryption key the desktop forwards with an active game', () => {
        const parsed = overlayStateSchema.parse({
            activeGames: [
                {
                    encryptionKey: 'secret',
                    gameId: 1,
                    gameLength: 300,
                    platformId: 'KR',
                    proPlayers: [PRO],
                },
            ],
            mode: 'poll',
            poll: { options: [], status: 'idle', totalVotes: 0 },
        })

        expect(
            parsed.mode === 'poll' && parsed.activeGames?.[0]
        ).not.toHaveProperty('encryptionKey')
    })

    test('rejects a spectating target without a riot id', () => {
        expect(
            overlayStateSchema.safeParse({
                gameName: '',
                mode: 'spectating',
                region: 'kr',
                tagLine: 'KR1',
            }).success
        ).toBe(false)
    })
})

describe('overlayProPlayerShape', () => {
    test('lets a strict consumer refuse fields the overlay does not know', () => {
        const strict = z.strictObject(overlayProPlayerShape)

        expect(strict.safeParse(PRO).success).toBe(true)
        expect(strict.safeParse({ ...PRO, puuid: 'x' }).success).toBe(false)
    })
})
