import { beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { app } from '../../index.ts'
import { createAdminToken } from '../../middleware/auth.ts'
import { redis } from '../../test/setup.ts'

async function postState(body: unknown) {
    return app.request('/api/overlay/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await createAdminToken()}` },
        body: JSON.stringify(body),
    })
}

function readState(key: string) {
    return app.request(`/api/overlay/state?key=${encodeURIComponent(key)}`)
}

// The exact payloads apps/desktop/src/app.tsx sends, with the poll as twitch-bot.ts builds it
// and the active game as /api/live/active returns it.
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
const ACTIVE_GAME = {
    gameId: 1,
    platformId: 'KR',
    encryptionKey: 'spectator-secret',
    gameStartTime: 1_700_000_000_000,
    gameLength: 300,
    region: 'kr',
    proPlayers: [PRO, { ...PRO, rosterName: null, rank: null, leaguePoints: null, role: null }],
}
const POLL = {
    status: 'active',
    options: [
        {
            index: 1,
            label: 'KR — Faker',
            players: ['Faker', null],
            playerSlugs: ['faker', 'other'],
            region: 'kr',
            gameName: 'Hide on bush',
            tagLine: 'KR1',
            votes: 0,
        },
    ],
    totalVotes: 0,
    duration: 45,
    startedAt: 1_700_000_000_000,
    timeLeft: 45,
}
const DESKTOP_PAYLOADS = {
    idle: { mode: 'idle' },
    poll: { mode: 'poll', poll: POLL, activeGames: [ACTIVE_GAME] },
    'poll with no games yet': { mode: 'poll', poll: { ...POLL, status: 'ended', winner: 1 }, activeGames: [] },
    spectating: { mode: 'spectating', gameName: 'Hide on bush', tagLine: 'KR1', region: 'kr' },
}

beforeEach(() => {
    redis.entries.clear()
})

describe('POST /api/overlay/state', () => {
    for (const [name, payload] of Object.entries(DESKTOP_PAYLOADS)) {
        test(`accepts the desktop's ${name} state and serves it back`, async () => {
            expect((await postState(payload)).status).toBe(200)
            const served = (await (await readState('overlay-key')).json()) as { mode: string }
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
        'an unknown mode': { mode: 'party' },
        'spectating without a player': { mode: 'spectating', region: 'kr' },
        'a poll without options': { mode: 'poll', poll: { status: 'active', totalVotes: 0 } },
        'a non-object': ['idle'],
    }
    for (const [name, payload] of Object.entries(invalid)) {
        test(`rejects ${name} with 400 and stores nothing`, async () => {
            const res = await postState(payload)
            expect(res.status).toBe(400)
            expect(typeof ((await res.json()) as { error: unknown }).error).toBe('string')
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

    // A state stored by an older release, or edited by hand, must not reach the overlay page.
    test('a stored state that no longer matches the schema reads as idle', async () => {
        redis.entries.set('overlay:state', JSON.stringify({ mode: 'poll', poll: { status: 'counting' } }))

        expect(await (await readState('overlay-key')).json()).toEqual({ mode: 'idle' })
    })

    test('verify answers for the right key only', async () => {
        const verify = async (key: string) =>
            ((await (await app.request(`/api/overlay/verify?key=${key}`)).json()) as { valid: boolean }).valid
        expect(await verify('overlay-key')).toBe(true)
        expect(await verify('overlay')).toBe(false)
    })

    // verify is an oracle for the overlay key, so an outage of the rate-limit store must not
    // open it to unlimited guessing.
    test('verify is refused while the rate-limit store is unreachable', async () => {
        const outage = spyOn(redis, 'evalsha').mockRejectedValue(new Error('redis down'))
        try {
            const res = await app.request('/api/overlay/verify?key=overlay-key')

            expect(res.status).toBe(429)
            expect(await res.json()).toEqual({ error: 'Too many requests. Please try again later.' })
        } finally {
            outage.mockRestore()
            await app.request('/api/overlay/verify?key=overlay-key')
        }
    })
})
