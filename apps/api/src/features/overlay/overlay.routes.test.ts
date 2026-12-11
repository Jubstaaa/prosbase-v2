import { beforeEach, describe, expect, test, vi } from 'vitest'

import { app } from '@/index.ts'
import { createAdminToken } from '@/middleware/auth.ts'
import { redis } from '@/test/setup.ts'

async function postState(body: unknown) {
    return app.request('/api/overlay/state', {
        body: JSON.stringify(body),
        headers: {
            'Authorization': `Bearer ${await createAdminToken()}`,
            'Content-Type': 'application/json',
        },
        method: 'POST',
    })
}

function readState(key: string) {
    return app.request(`/api/overlay/state?key=${encodeURIComponent(key)}`)
}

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
const ACTIVE_GAME = {
    encryptionKey: 'spectator-secret',
    gameId: 1,
    gameLength: 300,
    gameStartTime: 1_700_000_000_000,
    platformId: 'KR',
    proPlayers: [
        PRO,
        {
            ...PRO,
            leaguePoints: null,
            rank: null,
            role: null,
            rosterName: null,
        },
    ],
    region: 'kr',
}
const POLL = {
    duration: 45,
    options: [
        {
            gameName: 'Hide on bush',
            index: 1,
            label: 'KR — Faker',
            players: ['Faker', null],
            playerSlugs: ['faker', 'other'],
            region: 'kr',
            tagLine: 'KR1',
            votes: 0,
        },
    ],
    startedAt: 1_700_000_000_000,
    status: 'active',
    timeLeft: 45,
    totalVotes: 0,
}
const DESKTOP_PAYLOADS = {
    'idle': { mode: 'idle' },
    'poll': { activeGames: [ACTIVE_GAME], mode: 'poll', poll: POLL },
    'poll with no games yet': {
        activeGames: [],
        mode: 'poll',
        poll: { ...POLL, status: 'ended', winner: 1 },
    },
    'spectating': {
        gameName: 'Hide on bush',
        mode: 'spectating',
        region: 'kr',
        tagLine: 'KR1',
    },
}

beforeEach(() => {
    redis.entries.clear()
})

describe('POST /api/overlay/state', () => {
    for (const [name, payload] of Object.entries(DESKTOP_PAYLOADS)) {
        test(`accepts the desktop's ${name} state and serves it back`, async () => {
            expect((await postState(payload)).status).toBe(200)
            const served = (await (await readState('overlay-key')).json()) as {
                mode: string
            }
            expect(served.mode).toBe(payload.mode)
        })
    }

    test('does not pass the spectator encryption key on to the overlay', async () => {
        await postState(DESKTOP_PAYLOADS.poll)
        const served = (await (await readState('overlay-key')).json()) as {
            activeGames: { encryptionKey?: string; proPlayers: unknown[] }[]
        }
        expect(served.activeGames[0]?.encryptionKey).toBeUndefined()
        expect(served.activeGames[0]?.proPlayers[0]).toEqual(PRO)
    })

    const invalid = {
        'a non-object': ['idle'],
        'an unknown mode': { mode: 'party' },
        'a poll without options': {
            mode: 'poll',
            poll: { status: 'active', totalVotes: 0 },
        },
        'spectating without a player': { mode: 'spectating', region: 'kr' },
    }
    for (const [name, payload] of Object.entries(invalid)) {
        test(`rejects ${name} with 400 and stores nothing`, async () => {
            const res = await postState(payload)
            expect(res.status).toBe(400)
            expect(
                typeof ((await res.json()) as { error: unknown }).error
            ).toBe('string')
            expect(redis.entries.size).toBe(0)
        })
    }
})

describe('overlay key', () => {
    test('a wrong key of any length is refused', async () => {
        for (const key of ['overlay-kez', 'x', 'overlay-key-but-longer']) {
            expect((await readState(key)).status).toBe(401)
        }
    })

    test('the right key reads the state, idle when none was posted', async () => {
        const res = await readState('overlay-key')
        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ mode: 'idle' })
    })

    test('a stored state that no longer matches the schema reads as idle', async () => {
        redis.entries.set(
            'overlay:state',
            JSON.stringify({ mode: 'poll', poll: { status: 'counting' } })
        )

        expect(await (await readState('overlay-key')).json()).toEqual({
            mode: 'idle',
        })
    })

    test('verify answers for the right key only', async () => {
        const verify = async (key: string) =>
            (
                (await (
                    await app.request(`/api/overlay/verify?key=${key}`)
                ).json()) as { valid: boolean }
            ).valid
        expect(await verify('overlay-key')).toBe(true)
        expect(await verify('overlay')).toBe(false)
    })

    test('a correct key can poll state without hitting the limit', async () => {
        for (let poll = 0; poll < 15; poll++) {
            expect((await readState('overlay-key')).status).toBe(200)
        }
    })

    test('state stops answering a client after ten wrong keys, even with the right one', async () => {
        for (let guess = 0; guess < 10; guess++) {
            expect((await readState(`guess-${String(guess)}`)).status).toBe(401)
        }
        expect((await readState('overlay-key')).status).toBe(429)
    })

    test('verify is refused while the rate-limit store is unreachable', async () => {
        const outage = vi
            .spyOn(redis, 'evalsha')
            .mockRejectedValue(new Error('redis down'))
        try {
            const res = await app.request('/api/overlay/verify?key=overlay-key')

            expect(res.status).toBe(429)
            expect(await res.json()).toEqual({
                error: 'Too many requests. Please try again later.',
            })
        } finally {
            outage.mockRestore()
            await app.request('/api/overlay/verify?key=overlay-key')
        }
    })
})
