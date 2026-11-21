import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { playerNationalities, playerSocialLinks, players } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import type { LiveStream } from '@prosbase/shared'
import { liveStreamList, processStreamStatus } from './stream-status.ts'
import type { StreamStatusDeps } from './stream-status.ts'
import { createLogger } from '../runtime/logger.ts'

afterEach(() => mock.restore())

function logLines() {
    const lines: { level: string; fields: unknown }[] = []
    const log = createLogger('stream-status')
    for (const level of ['debug', 'info', 'warn', 'error'] as const)
        spyOn(log, level).mockImplementation((fields: unknown) => void lines.push({ level, fields }))
    return lines
}

type Player = { id: number; rosterName: string; slug: string; photo: string | null; role: string | null }

function fakeDb({
    links,
    playerRows = [],
    nationalities = [],
}: {
    links: { playerId: number; link: string }[]
    playerRows?: Player[]
    nationalities?: { playerId: number; code: string }[]
}) {
    const rows = new Map<unknown, unknown[]>([
        [playerSocialLinks, links],
        [players, playerRows],
        [playerNationalities, nationalities],
    ])
    const db = {
        select: () => ({
            from: (table: unknown) => {
                if (!rows.has(table)) throw new Error('unexpected select')
                return { where: () => Promise.resolve(rows.get(table)) }
            },
        }),
    }
    return db as unknown as Database
}

function memoryRedis(initial: Record<string, string> = {}) {
    const entries = new Map(Object.entries(initial))
    const ttls = new Map<string, number>()
    return {
        entries,
        ttls,
        set: (key: string, value: string, mode: string, ttl: number) => {
            if (mode !== 'EX') return Promise.reject(new Error('unexpected set mode'))
            entries.set(key, value)
            ttls.set(key, ttl)
            return Promise.resolve('OK' as const)
        },
    }
}

// Answers like Helix: only the logins that are live come back, with Twitch's own casing.
function twitch(live: Record<string, number>, { failBatch }: { failBatch?: number } = {}) {
    const requested: string[][] = []
    const fetch = (url: string) => {
        const logins = new URL(url).searchParams.getAll('user_login')
        requested.push(logins)
        if (failBatch === requested.length) return Promise.resolve(new Response('token expired', { status: 401 }))
        const data = logins
            .filter((login) => login in live)
            .map((login) => ({ user_login: login.toUpperCase(), viewer_count: live[login] }))
        return Promise.resolve(Response.json({ data }))
    }
    return { fetch, requested }
}

const KEY = SHARED_REDIS_KEYS.liveStreams
const player = (id: number, rosterName: string): Player => ({ id, rosterName, slug: rosterName.toLowerCase(), photo: null, role: 'MID' })
const credentials = { twitchClientId: 'client', twitchOauthToken: 'token' }

const stored = (redis: ReturnType<typeof memoryRedis>) => JSON.parse(redis.entries.get(KEY)!) as LiveStream[]

async function run(redis: ReturnType<typeof memoryRedis>, deps: Partial<StreamStatusDeps>) {
    await processStreamStatus(redis, { ...credentials, ...deps })
}

describe('processStreamStatus', () => {
    test('caches the players live right now, most watched first, with their profile', async () => {
        const redis = memoryRedis()
        const db = fakeDb({
            links: [
                { playerId: 1, link: 'https://www.twitch.tv/Faker' },
                { playerId: 2, link: 'https://twitch.tv/caps/' },
                { playerId: 3, link: 'https://www.twitch.tv/offline_one' },
            ],
            playerRows: [player(1, 'Faker'), player(2, 'Caps'), player(3, 'Sleepy')],
            nationalities: [
                { playerId: 1, code: 'KR' },
                { playerId: 2, code: 'DK' },
            ],
        })

        await run(redis, { db, fetch: twitch({ faker: 1200, caps: 30_000 }).fetch })

        expect(stored(redis)).toEqual([
            {
                username: 'caps',
                viewerCount: 30_000,
                player: { rosterName: 'Caps', slug: 'caps', photo: null, role: 'MID', nationalities: [{ code: 'DK' }] },
            },
            {
                username: 'faker',
                viewerCount: 1200,
                player: { rosterName: 'Faker', slug: 'faker', photo: null, role: 'MID', nationalities: [{ code: 'KR' }] },
            },
        ])
        expect(redis.ttls.get(KEY)).toBe(300)
    })

    // Regression: Leaguepedia's Stream field is free text. Anything but the bare
    // `https://www.twitch.tv/<login>` form was turned into a login that does not exist
    // (`m.twitch.tv/faker` -> `mtwitchtvfaker`, `?lang=ko` -> `fakerlangko`), so the
    // player never showed as live.
    test('reads the channel from every common form of a Twitch link', async () => {
        const forms = [
            'https://www.twitch.tv/one',
            'http://twitch.tv/two/',
            'https://m.twitch.tv/three',
            'twitch.tv/four',
            'www.twitch.tv/five',
            'https://www.twitch.tv/six?lang=ko',
            'https://www.twitch.tv/seven/videos',
            ' https://www.twitch.tv/Eight ',
            'nine_9',
        ]
        const links = forms.map((link, i) => ({ playerId: i, link }))
        const { fetch, requested } = twitch({})

        await run(memoryRedis(), { db: fakeDb({ links }), fetch })

        expect(requested.flat().sort()).toEqual(['eight', 'five', 'four', 'nine_9', 'one', 'seven', 'six', 'three', 'two'])
    })

    test('skips links that are not a Twitch channel', async () => {
        const links = ['https://www.youtube.com/@faker', 'https://www.twitch.tv/', 'not a link'].map((link, i) => ({ playerId: i, link }))
        const { fetch, requested } = twitch({})

        await run(memoryRedis(), { db: fakeDb({ links }), fetch })

        expect(requested).toEqual([])
    })

    // Every link failing to parse means the links changed shape, not that nobody streams.
    test('warns when no Twitch link could be read as a channel', async () => {
        const lines = logLines()
        const links = ['https://www.twitch.tv/', 'not a link'].map((link, i) => ({ playerId: i, link }))

        await run(memoryRedis(), { db: fakeDb({ links }), fetch: twitch({}).fetch })

        expect(lines).toContainEqual({ level: 'warn', fields: { links: 2, unreadable: 2 } })
    })

    test('counts the links it could not read and the batches Twitch failed in the run summary', async () => {
        const lines = logLines()
        const links = [
            ...Array.from({ length: 150 }, (_, i) => ({ playerId: i, link: `https://www.twitch.tv/streamer_${i}` })),
            { playerId: 999, link: 'not a link' },
        ]
        const db = fakeDb({ links, playerRows: [player(149, 'Last')] })

        await run(memoryRedis(), { db, fetch: twitch({ streamer_149: 20 }, { failBatch: 1 }).fetch })

        expect(lines).toContainEqual({ level: 'info', fields: { streams: 1, unreadableLinks: 1, failedBatches: 1 } })
    })

    test('leaves out a live channel whose player no longer exists', async () => {
        const redis = memoryRedis()
        const db = fakeDb({ links: [{ playerId: 9, link: 'https://www.twitch.tv/ghost' }], playerRows: [] })

        await run(redis, { db, fetch: twitch({ ghost: 50 }).fetch })

        expect(stored(redis)).toEqual([])
    })

    test('asks Twitch at most 100 channels at a time', async () => {
        const redis = memoryRedis()
        const links = Array.from({ length: 250 }, (_, i) => ({ playerId: i, link: `https://www.twitch.tv/streamer_${i}` }))
        const { fetch, requested } = twitch({ streamer_0: 1, streamer_249: 2 })

        await run(redis, { db: fakeDb({ links, playerRows: [player(0, 'First'), player(249, 'Last')] }), fetch })

        expect(requested.map((batch) => batch.length)).toEqual([100, 100, 50])
        expect(stored(redis).map((stream) => stream.username)).toEqual(['streamer_249', 'streamer_0'])
    })

    test('stores an empty list when nobody has a Twitch link', async () => {
        const redis = memoryRedis({ [KEY]: '[{"username":"stale"}]' })
        const { fetch, requested } = twitch({})

        await run(redis, { db: fakeDb({ links: [] }), fetch })

        expect(stored(redis)).toEqual([])
        expect(requested).toEqual([])
    })

    test('a Twitch outage keeps the last good list and fails the job', async () => {
        const redis = memoryRedis({ [KEY]: '[{"username":"faker"}]' })
        const db = fakeDb({ links: [{ playerId: 1, link: 'https://www.twitch.tv/faker' }], playerRows: [player(1, 'Faker')] })

        await expect(run(redis, { db, fetch: twitch({}, { failBatch: 1 }).fetch })).rejects.toThrow('Twitch batches failed')

        expect(redis.entries.get(KEY)).toBe('[{"username":"faker"}]')
    })

    test('a network error counts as an outage too', async () => {
        const redis = memoryRedis({ [KEY]: '[]' })
        const db = fakeDb({ links: [{ playerId: 1, link: 'https://www.twitch.tv/faker' }] })
        const fetch = () => Promise.reject(new Error('getaddrinfo ENOTFOUND'))

        await expect(run(redis, { db, fetch })).rejects.toThrow()
        expect(redis.ttls.size).toBe(0)
    })

    // A reshaped answer must not read as "nobody is live" and wipe the cached list.
    test('an answer in an unexpected shape counts as an outage and keeps the last good list', async () => {
        const redis = memoryRedis({ [KEY]: '[{"username":"faker"}]' })
        const db = fakeDb({ links: [{ playerId: 1, link: 'https://www.twitch.tv/faker' }] })
        const fetch = () => Promise.resolve(Response.json({ data: [{ user_login: 'faker', viewer_count: 'many' }] }))

        await expect(run(redis, { db, fetch })).rejects.toThrow('Twitch batches failed')
        expect(redis.entries.get(KEY)).toBe('[{"username":"faker"}]')
    })

    test('one failed batch still publishes the batches that answered', async () => {
        const redis = memoryRedis()
        const links = Array.from({ length: 150 }, (_, i) => ({ playerId: i, link: `https://www.twitch.tv/streamer_${i}` }))
        const db = fakeDb({ links, playerRows: [player(0, 'First'), player(149, 'Last')] })

        await run(redis, { db, fetch: twitch({ streamer_0: 10, streamer_149: 20 }, { failBatch: 1 }).fetch })

        expect(stored(redis).map((stream) => stream.username)).toEqual(['streamer_149'])
    })

    test('without Twitch credentials it neither calls Twitch nor touches the cache', async () => {
        const redis = memoryRedis({ [KEY]: '[{"username":"faker"}]' })
        const { fetch, requested } = twitch({ faker: 1 })

        await processStreamStatus(redis, {
            db: fakeDb({ links: [{ playerId: 1, link: 'https://www.twitch.tv/faker' }] }),
            fetch,
            twitchClientId: undefined,
            twitchOauthToken: 'token',
        })

        expect(requested).toEqual([])
        expect(redis.entries.get(KEY)).toBe('[{"username":"faker"}]')
    })
})

describe('liveStreamList', () => {
    const faker = player(1, 'Faker')
    const chovy = player(2, 'Chovy')
    const profiles = new Map([
        [1, faker],
        [2, chovy],
    ])

    test('lists the live channels of known players, most watched first, with their nationalities', () => {
        const list = liveStreamList({
            viewersByLogin: new Map([
                ['faker', 500],
                ['chovy', 900],
            ]),
            playerIdByLogin: new Map([
                ['faker', 1],
                ['chovy', 2],
            ]),
            profiles,
            nationalities: new Map([[1, ['KR']]]),
        })

        expect(list.map((stream) => [stream.username, stream.viewerCount])).toEqual([
            ['chovy', 900],
            ['faker', 500],
        ])
        expect(list[1]!.player).toEqual({ rosterName: 'Faker', slug: 'faker', photo: null, role: 'MID', nationalities: [{ code: 'KR' }] })
        expect(list[0]!.player.nationalities).toEqual([])
    })

    test('leaves out channels with no viewers and channels whose player is gone', () => {
        const list = liveStreamList({
            viewersByLogin: new Map([
                ['faker', 0],
                ['ghost', 50],
            ]),
            playerIdByLogin: new Map([
                ['faker', 1],
                ['ghost', 99],
            ]),
            profiles,
            nationalities: new Map(),
        })

        expect(list).toEqual([])
    })
})
