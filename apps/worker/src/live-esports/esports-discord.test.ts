import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { EsportsEvent } from '@prosbase/shared'
import { announceLiveMatches } from './esports-discord.ts'
import { createLogger } from '../runtime/logger.ts'

const WEBHOOK = 'https://discord.test/api/webhooks/1/secret'
const site = { siteUrl: 'https://prosbase.com' }

// Like Redis, SET NX is decided atomically on arrival; the round trip around it is what lets
// two overlapping polls interleave.
function memoryRedis() {
    const entries = new Map<string, { value: string; ttl: number }>()
    const set = async (key: string, value: string, ...options: (string | number)[]) => {
        await Bun.sleep(1)
        if (options.includes('NX') && entries.has(key)) return null
        entries.set(key, { value, ttl: Number(options[options.indexOf('EX') + 1]) })
        return 'OK' as const
    }
    return { entries, set }
}

function discord({ status = 204, delayMs = 5 }: { status?: number; delayMs?: number } = {}) {
    const posts: { url: string; body: { embeds: { url: string }[]; allowed_mentions?: unknown } }[] = []
    const fetch = async (url: string, init: RequestInit) => {
        posts.push({ url, body: JSON.parse(String(init.body)) })
        await Bun.sleep(delayMs)
        return new Response(null, { status })
    }
    return { fetch, posts }
}

const event = (matchId: string, home = 'T1', away = 'Gen.G'): EsportsEvent => ({
    matchId,
    startTime: '2026-11-19T10:00:00Z',
    state: 'inProgress',
    blockName: 'Finals',
    league: { slug: 'lck', name: 'LCK', image: null },
    bestOf: 5,
    teams: [
        { id: '1', name: home, code: home, image: 'https://img.test/t1.png', prosbaseSlug: null, gameWins: 0, outcome: null, record: null },
        { id: '2', name: away, code: away, image: null, prosbaseSlug: null, gameWins: 0, outcome: null, record: null },
    ],
    streams: [],
})

let warn: ReturnType<typeof spyOn>
beforeEach(() => {
    warn = spyOn(createLogger('esports-discord'), 'warn')
})
afterEach(() => warn.mockRestore())

describe('announceLiveMatches', () => {
    test('posts a live embed linking to the match page', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord()

        await announceLiveMatches(redis, [event('m1')], { ...site, webhookUrl: WEBHOOK, fetch })

        expect(posts).toHaveLength(1)
        expect(posts[0]!.url).toBe(WEBHOOK)
        expect(posts[0]!.body.embeds[0]!).toMatchObject({
            title: '🔴 T1 vs Gen.G is live',
            url: 'https://prosbase.com/esports/match/m1',
            description: 'LCK · Finals · Bo5',
            thumbnail: { url: 'https://img.test/t1.png' },
        })
        // Team names come from a third-party feed; "@everyone" in one must not ping the server.
        expect(posts[0]!.body.allowed_mentions).toEqual({ parse: [] })
    })

    test('a match still live on the next poll is not announced again', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord()

        await announceLiveMatches(redis, [event('m1')], { ...site, webhookUrl: WEBHOOK, fetch })
        await announceLiveMatches(redis, [event('m1'), event('m2', 'G2', 'FNC')], { ...site, webhookUrl: WEBHOOK, fetch })

        expect(posts.map((post) => post.body.embeds[0]!.url)).toEqual([
            'https://prosbase.com/esports/match/m1',
            'https://prosbase.com/esports/match/m2',
        ])
    })

    test('two overlapping polls announce each match exactly once', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord({ delayMs: 20 })
        const live = [event('m1'), event('m2', 'G2', 'FNC')]

        await Promise.all([
            announceLiveMatches(redis, live, { ...site, webhookUrl: WEBHOOK, fetch }),
            announceLiveMatches(redis, live, { ...site, webhookUrl: WEBHOOK, fetch }),
            announceLiveMatches(redis, [...live].reverse(), { ...site, webhookUrl: WEBHOOK, fetch }),
        ])

        expect(posts.map((post) => post.body.embeds[0]!.url).sort()).toEqual([
            'https://prosbase.com/esports/match/m1',
            'https://prosbase.com/esports/match/m2',
        ])
    })

    test('a rejected post is logged and not retried into a duplicate', async () => {
        const redis = memoryRedis()
        const failing = discord({ status: 500 })

        await announceLiveMatches(redis, [event('m1')], { ...site, webhookUrl: WEBHOOK, fetch: failing.fetch })
        const healthy = discord()
        await announceLiveMatches(redis, [event('m1')], { ...site, webhookUrl: WEBHOOK, fetch: healthy.fetch })

        expect(failing.posts).toHaveLength(1)
        expect(healthy.posts).toHaveLength(0)
        expect(warn).toHaveBeenCalledWith(
            expect.objectContaining({ matchId: 'm1' }),
            expect.stringContaining('Announcing m1 failed: Discord webhook responded with status 500'),
        )
    })

    test('a network error on one match does not stop the others', async () => {
        const redis = memoryRedis()
        const posted: string[] = []
        const fetch = async (_url: string, init: RequestInit) => {
            const url: string = JSON.parse(String(init.body)).embeds[0].url
            if (url.endsWith('/m1')) throw new Error('ECONNRESET')
            posted.push(url)
            return new Response(null, { status: 204 })
        }

        await announceLiveMatches(redis, [event('m1'), event('m2')], { ...site, webhookUrl: WEBHOOK, fetch })

        expect(posted).toEqual(['https://prosbase.com/esports/match/m2'])
        expect(warn).toHaveBeenCalledWith(expect.objectContaining({ matchId: 'm1' }), expect.stringContaining('Announcing m1 failed'))
    })

    test('the once-only marker expires after a day', async () => {
        const redis = memoryRedis()

        await announceLiveMatches(redis, [event('m1')], { ...site, webhookUrl: WEBHOOK, fetch: discord().fetch })

        expect(redis.entries.get('esports:announced:m1')?.ttl).toBe(24 * 60 * 60)
    })

    test('without a webhook nothing is posted and no match is marked as announced', async () => {
        const redis = memoryRedis()
        const { fetch, posts } = discord()

        await announceLiveMatches(redis, [event('m1')], { ...site, webhookUrl: undefined, fetch })

        expect(posts).toEqual([])
        expect(redis.entries.size).toBe(0)
    })
})
