import type { EsportsEvent } from '@prosbase/shared/esports'

import {
    afterEach,
    beforeEach,
    describe,
    expect,
    type Mock,
    spyOn,
    test,
} from 'bun:test'

import { createLogger } from '../runtime/logger.ts'
import { announceLiveMatches } from './esports-discord.ts'

const WEBHOOK = 'https://discord.test/api/webhooks/1/secret'
const site = { siteUrl: 'https://prosbase.com' }

interface WebhookBody {
    allowed_mentions?: unknown
    embeds: { url: string }[]
}

function discord({
    delayMs = 5,
    status = 204,
}: { delayMs?: number; status?: number } = {}) {
    const posts: { body: WebhookBody; url: string }[] = []
    const fetch = async (url: string, init: RequestInit) => {
        posts.push({ body: webhookBody(init), url })
        await Bun.sleep(delayMs)
        return new Response(null, { status })
    }
    return { fetch, posts }
}

function memoryRedis() {
    const entries = new Map<string, { ttl: number; value: string }>()
    const set = async (
        key: string,
        value: string,
        ...options: (number | string)[]
    ) => {
        await Bun.sleep(1)
        if (options.includes('NX') && entries.has(key)) return null
        entries.set(key, {
            ttl: Number(options[options.indexOf('EX') + 1]),
            value,
        })
        return 'OK' as const
    }
    return { entries, set }
}

function webhookBody(init: RequestInit): WebhookBody {
    if (typeof init.body !== 'string')
        throw new TypeError('expected a JSON string body')
    return JSON.parse(init.body) as WebhookBody
}

const event = (matchId: string, home = 'T1', away = 'Gen.G'): EsportsEvent => ({
    bestOf: 5,
    blockName: 'Finals',
    league: { image: null, name: 'LCK', slug: 'lck' },
    matchId,
    startTime: '2026-11-19T10:00:00Z',
    state: 'inProgress',
    streams: [],
    teams: [
        {
            code: home,
            gameWins: 0,
            id: '1',
            image: 'https://img.test/t1.png',
            name: home,
            outcome: null,
            prosbaseSlug: null,
            record: null,
        },
        {
            code: away,
            gameWins: 0,
            id: '2',
            image: null,
            name: away,
            outcome: null,
            prosbaseSlug: null,
            record: null,
        },
    ],
})

const log = createLogger('esports-discord')
let warn: Mock<typeof log.warn>
beforeEach(() => {
    warn = spyOn(log, 'warn')
})
afterEach(() => warn.mockRestore())

describe('announceLiveMatches', () => {
    test('posts a live embed linking to the match page', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord()

        await announceLiveMatches(redis, [event('m1')], {
            ...site,
            fetch,
            webhookUrl: WEBHOOK,
        })

        expect(posts).toHaveLength(1)
        expect(posts[0]!.url).toBe(WEBHOOK)
        expect(posts[0]!.body.embeds[0]!).toMatchObject({
            description: 'LCK · Finals · Bo5',
            thumbnail: { url: 'https://img.test/t1.png' },
            title: '🔴 T1 vs Gen.G is live',
            url: 'https://prosbase.com/esports/match/m1',
        })

        expect(posts[0]!.body.allowed_mentions).toEqual({ parse: [] })
    })

    test('a match still live on the next poll is not announced again', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord()

        await announceLiveMatches(redis, [event('m1')], {
            ...site,
            fetch,
            webhookUrl: WEBHOOK,
        })
        await announceLiveMatches(
            redis,
            [event('m1'), event('m2', 'G2', 'FNC')],
            { ...site, fetch, webhookUrl: WEBHOOK }
        )

        expect(posts.map(post => post.body.embeds[0]!.url)).toEqual([
            'https://prosbase.com/esports/match/m1',
            'https://prosbase.com/esports/match/m2',
        ])
    })

    test('two overlapping polls announce each match exactly once', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord({ delayMs: 20 })
        const live = [event('m1'), event('m2', 'G2', 'FNC')]

        await Promise.all([
            announceLiveMatches(redis, live, {
                ...site,
                fetch,
                webhookUrl: WEBHOOK,
            }),
            announceLiveMatches(redis, live, {
                ...site,
                fetch,
                webhookUrl: WEBHOOK,
            }),
            announceLiveMatches(redis, [...live].reverse(), {
                ...site,
                fetch,
                webhookUrl: WEBHOOK,
            }),
        ])

        expect(posts.map(post => post.body.embeds[0]!.url).sort()).toEqual([
            'https://prosbase.com/esports/match/m1',
            'https://prosbase.com/esports/match/m2',
        ])
    })

    test('a rejected post is logged and not retried into a duplicate', async () => {
        const redis = memoryRedis()
        const failing = discord({ status: 500 })

        await announceLiveMatches(redis, [event('m1')], {
            ...site,
            fetch: failing.fetch,
            webhookUrl: WEBHOOK,
        })
        const healthy = discord()
        await announceLiveMatches(redis, [event('m1')], {
            ...site,
            fetch: healthy.fetch,
            webhookUrl: WEBHOOK,
        })

        expect(failing.posts).toHaveLength(1)
        expect(healthy.posts).toHaveLength(0)
        expect(warn).toHaveBeenCalledWith(
            expect.objectContaining({ matchId: 'm1' }),
            expect.stringContaining(
                'Announcing m1 failed: Discord webhook responded with status 500'
            )
        )
    })

    test('a network error on one match does not stop the others', async () => {
        const redis = memoryRedis()
        const posted: string[] = []
        const fetch = (_url: string, init: RequestInit) => {
            const url = webhookBody(init).embeds[0]!.url
            if (url.endsWith('/m1'))
                return Promise.reject(new Error('ECONNRESET'))
            posted.push(url)
            return Promise.resolve(new Response(null, { status: 204 }))
        }

        await announceLiveMatches(redis, [event('m1'), event('m2')], {
            ...site,
            fetch,
            webhookUrl: WEBHOOK,
        })

        expect(posted).toEqual(['https://prosbase.com/esports/match/m2'])
        expect(warn).toHaveBeenCalledWith(
            expect.objectContaining({ matchId: 'm1' }),
            expect.stringContaining('Announcing m1 failed')
        )
    })

    test('the once-only marker expires after a day', async () => {
        const redis = memoryRedis()

        await announceLiveMatches(redis, [event('m1')], {
            ...site,
            fetch: discord().fetch,
            webhookUrl: WEBHOOK,
        })

        expect(redis.entries.get('esports:announced:m1')?.ttl).toBe(
            24 * 60 * 60
        )
    })

    test('without a webhook nothing is posted and no match is marked as announced', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord()

        await announceLiveMatches(redis, [event('m1')], {
            ...site,
            fetch,
            webhookUrl: undefined,
        })

        expect(posts).toEqual([])
        expect(redis.entries.size).toBe(0)
    })
})
