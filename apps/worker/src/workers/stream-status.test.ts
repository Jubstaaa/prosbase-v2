import type { Database } from '@prosbase/db'
import type { LiveStream } from '@prosbase/shared/player'

import { playerNationalities, players, playerSocialLinks } from '@prosbase/db'
import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'

import type { StreamStatusDeps } from './stream-status.ts'

import { createLogger } from '../runtime/logger.ts'
import { liveStreamList, processStreamStatus } from './stream-status.ts'

afterEach(() => mock.restore())

interface Player {
    id: number
    photo: null | string
    role: null | string
    rosterName: string
    slug: string
}

function fakeDb({
    links,
    nationalities = [],
    playerRows = [],
}: {
    links: { link: string; playerId: number }[]
    nationalities?: { code: string; playerId: number }[]
    playerRows?: Player[]
}) {
    const rows = new Map<unknown, unknown[]>([
        [playerNationalities, nationalities],
        [players, playerRows],
        [playerSocialLinks, links],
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

function logLines() {
    const lines: { fields: unknown; level: string }[] = []
    const log = createLogger('stream-status')
    for (const level of ['debug', 'info', 'warn', 'error'] as const)
        spyOn(log, level).mockImplementation(
            (fields: unknown) => void lines.push({ fields, level })
        )
    return lines
}

function memoryRedis(initial: Record<string, string> = {}) {
    const entries = new Map(Object.entries(initial))
    const ttls = new Map<string, number>()
    return {
        entries,
        set: (key: string, value: string, mode: string, ttl: number) => {
            if (mode !== 'EX')
                return Promise.reject(new Error('unexpected set mode'))
            entries.set(key, value)
            ttls.set(key, ttl)
            return Promise.resolve('OK' as const)
        },
        ttls,
    }
}

function twitch(
    live: Record<string, number>,
    { failBatch }: { failBatch?: number } = {}
) {
    const requested: string[][] = []
    const fetch = (url: string) => {
        const logins = new URL(url).searchParams.getAll('user_login')
        requested.push(logins)
        if (failBatch === requested.length)
            return Promise.resolve(
                new Response('token expired', { status: 401 })
            )
        const data = logins
            .filter(login => login in live)
            .map(login => ({
                user_login: login.toUpperCase(),
                viewer_count: live[login],
            }))
        return Promise.resolve(Response.json({ data }))
    }
    return { fetch, requested }
}

const KEY = SHARED_REDIS_KEYS.liveStreams
const player = (id: number, rosterName: string): Player => ({
    id,
    photo: null,
    role: 'MID',
    rosterName,
    slug: rosterName.toLowerCase(),
})
const credentials = { twitchClientId: 'client', twitchOauthToken: 'token' }

const stored = (redis: ReturnType<typeof memoryRedis>) =>
    JSON.parse(redis.entries.get(KEY)!) as LiveStream[]

async function run(
    redis: ReturnType<typeof memoryRedis>,
    deps: Partial<StreamStatusDeps>
) {
    await processStreamStatus(redis, { ...credentials, ...deps })
}

describe('processStreamStatus', () => {
    test('caches the players live right now, most watched first, with their profile', async () => {
        const redis = memoryRedis()
        const db = fakeDb({
            links: [
                { link: 'https://www.twitch.tv/Faker', playerId: 1 },
                { link: 'https://twitch.tv/caps/', playerId: 2 },
                { link: 'https://www.twitch.tv/offline_one', playerId: 3 },
            ],
            nationalities: [
                { code: 'KR', playerId: 1 },
                { code: 'DK', playerId: 2 },
            ],
            playerRows: [
                player(1, 'Faker'),
                player(2, 'Caps'),
                player(3, 'Sleepy'),
            ],
        })

        await run(redis, {
            db,
            fetch: twitch({ caps: 30_000, faker: 1200 }).fetch,
        })

        expect(stored(redis)).toEqual([
            {
                player: {
                    nationalities: [{ code: 'DK' }],
                    photo: null,
                    role: 'MID',
                    rosterName: 'Caps',
                    slug: 'caps',
                },
                username: 'caps',
                viewerCount: 30_000,
            },
            {
                player: {
                    nationalities: [{ code: 'KR' }],
                    photo: null,
                    role: 'MID',
                    rosterName: 'Faker',
                    slug: 'faker',
                },
                username: 'faker',
                viewerCount: 1200,
            },
        ])
        expect(redis.ttls.get(KEY)).toBe(300)
    })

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
        const links = forms.map((link, i) => ({ link, playerId: i }))
        const { fetch, requested } = twitch({})

        await run(memoryRedis(), { db: fakeDb({ links }), fetch })

        expect(requested.flat().sort()).toEqual([
            'eight',
            'five',
            'four',
            'nine_9',
            'one',
            'seven',
            'six',
            'three',
            'two',
        ])
    })

    test('skips links that are not a Twitch channel', async () => {
        const links = [
            'https://www.youtube.com/@faker',
            'https://www.twitch.tv/',
            'not a link',
        ].map((link, i) => ({ link, playerId: i }))
        const { fetch, requested } = twitch({})

        await run(memoryRedis(), { db: fakeDb({ links }), fetch })

        expect(requested).toEqual([])
    })

    test('warns when no Twitch link could be read as a channel', async () => {
        const lines = logLines()
        const links = ['https://www.twitch.tv/', 'not a link'].map(
            (link, i) => ({ link, playerId: i })
        )

        await run(memoryRedis(), {
            db: fakeDb({ links }),
            fetch: twitch({}).fetch,
        })

        expect(lines).toContainEqual({
            fields: { links: 2, unreadable: 2 },
            level: 'warn',
        })
    })

    test('counts the links it could not read and the batches Twitch failed in the run summary', async () => {
        const lines = logLines()
        const links = [
            ...Array.from({ length: 150 }, (_, i) => ({
                link: `https://www.twitch.tv/streamer_${i}`,
                playerId: i,
            })),
            { link: 'not a link', playerId: 999 },
        ]
        const db = fakeDb({ links, playerRows: [player(149, 'Last')] })

        await run(memoryRedis(), {
            db,
            fetch: twitch({ streamer_149: 20 }, { failBatch: 1 }).fetch,
        })

        expect(lines).toContainEqual({
            fields: { failedBatches: 1, streams: 1, unreadableLinks: 1 },
            level: 'info',
        })
    })

    test('leaves out a live channel whose player no longer exists', async () => {
        const redis = memoryRedis()
        const db = fakeDb({
            links: [{ link: 'https://www.twitch.tv/ghost', playerId: 9 }],
            playerRows: [],
        })

        await run(redis, { db, fetch: twitch({ ghost: 50 }).fetch })

        expect(stored(redis)).toEqual([])
    })

    test('asks Twitch at most 100 channels at a time', async () => {
        const redis = memoryRedis()
        const links = Array.from({ length: 250 }, (_, i) => ({
            link: `https://www.twitch.tv/streamer_${i}`,
            playerId: i,
        }))
        const { fetch, requested } = twitch({ streamer_0: 1, streamer_249: 2 })

        await run(redis, {
            db: fakeDb({
                links,
                playerRows: [player(0, 'First'), player(249, 'Last')],
            }),
            fetch,
        })

        expect(requested.map(batch => batch.length)).toEqual([100, 100, 50])
        expect(stored(redis).map(stream => stream.username)).toEqual([
            'streamer_249',
            'streamer_0',
        ])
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
        const db = fakeDb({
            links: [{ link: 'https://www.twitch.tv/faker', playerId: 1 }],
            playerRows: [player(1, 'Faker')],
        })

        await expect(
            run(redis, { db, fetch: twitch({}, { failBatch: 1 }).fetch })
        ).rejects.toThrow('Twitch batches failed')

        expect(redis.entries.get(KEY)).toBe('[{"username":"faker"}]')
    })

    test('a network error counts as an outage too', async () => {
        const redis = memoryRedis({ [KEY]: '[]' })
        const db = fakeDb({
            links: [{ link: 'https://www.twitch.tv/faker', playerId: 1 }],
        })
        const fetch = () => Promise.reject(new Error('getaddrinfo ENOTFOUND'))

        await expect(run(redis, { db, fetch })).rejects.toThrow()
        expect(redis.ttls.size).toBe(0)
    })

    test('an answer in an unexpected shape counts as an outage and keeps the last good list', async () => {
        const redis = memoryRedis({ [KEY]: '[{"username":"faker"}]' })
        const db = fakeDb({
            links: [{ link: 'https://www.twitch.tv/faker', playerId: 1 }],
        })
        const fetch = () =>
            Promise.resolve(
                Response.json({
                    data: [{ user_login: 'faker', viewer_count: 'many' }],
                })
            )

        await expect(run(redis, { db, fetch })).rejects.toThrow(
            'Twitch batches failed'
        )
        expect(redis.entries.get(KEY)).toBe('[{"username":"faker"}]')
    })

    test('one failed batch still publishes the batches that answered', async () => {
        const redis = memoryRedis()
        const links = Array.from({ length: 150 }, (_, i) => ({
            link: `https://www.twitch.tv/streamer_${i}`,
            playerId: i,
        }))
        const db = fakeDb({
            links,
            playerRows: [player(0, 'First'), player(149, 'Last')],
        })

        await run(redis, {
            db,
            fetch: twitch(
                { streamer_0: 10, streamer_149: 20 },
                { failBatch: 1 }
            ).fetch,
        })

        expect(stored(redis).map(stream => stream.username)).toEqual([
            'streamer_149',
        ])
    })

    test('without Twitch credentials it neither calls Twitch nor touches the cache', async () => {
        const redis = memoryRedis({ [KEY]: '[{"username":"faker"}]' })
        const { fetch, requested } = twitch({ faker: 1 })

        await processStreamStatus(redis, {
            db: fakeDb({
                links: [{ link: 'https://www.twitch.tv/faker', playerId: 1 }],
            }),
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
            nationalities: new Map([[1, ['KR']]]),
            playerIdByLogin: new Map([
                ['chovy', 2],
                ['faker', 1],
            ]),
            profiles,
            viewersByLogin: new Map([
                ['chovy', 900],
                ['faker', 500],
            ]),
        })

        expect(
            list.map(stream => [stream.username, stream.viewerCount])
        ).toEqual([
            ['chovy', 900],
            ['faker', 500],
        ])
        expect(list[1]!.player).toEqual({
            nationalities: [{ code: 'KR' }],
            photo: null,
            role: 'MID',
            rosterName: 'Faker',
            slug: 'faker',
        })
        expect(list[0]!.player.nationalities).toEqual([])
    })

    test('leaves out channels with no viewers and channels whose player is gone', () => {
        const list = liveStreamList({
            nationalities: new Map(),
            playerIdByLogin: new Map([
                ['faker', 1],
                ['ghost', 99],
            ]),
            profiles,
            viewersByLogin: new Map([
                ['faker', 0],
                ['ghost', 50],
            ]),
        })

        expect(list).toEqual([])
    })
})
