import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import { db as defaultDb, players, playerSocialLinks, playerNationalities } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { eq, inArray } from 'drizzle-orm'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import { z } from 'zod'
import { env } from '../runtime/env.ts'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES } from '../queues.ts'

const log = createLogger('stream-status')

const TWITCH_TIMEOUT_MS = 10_000
const REDIS_KEY = SHARED_REDIS_KEYS.liveStreams
const REDIS_TTL = 300

export interface StreamCache {
    set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>
}

export interface StreamStatusDeps {
    db: Database
    fetch: (url: string, init: RequestInit) => Promise<Response>
    twitchClientId: string | undefined
    twitchOauthToken: string | undefined
}

const defaultDeps: StreamStatusDeps = {
    db: defaultDb,
    fetch: (url, init) => fetch(url, init),
    twitchClientId: env.TWITCH_CLIENT_ID,
    twitchOauthToken: env.TWITCH_OAUTH_TOKEN,
}

const twitchStreams = z.object({ data: z.array(z.object({ user_login: z.string(), viewer_count: z.number() })) })

const TWITCH_LOGIN = /^\w{2,25}$/

// Links come from Leaguepedia's free-text Stream field (any scheme, subdomain, query or
// trailing path) or are a bare login typed in the admin.
function twitchLogin(link: string): string | null {
    const trimmed = link.trim()
    const url = URL.parse(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    if (!url) return null
    const isTwitch = url.hostname === 'twitch.tv' || url.hostname.endsWith('.twitch.tv')
    const login = isTwitch ? url.pathname.split('/')[1] : trimmed
    return login && TWITCH_LOGIN.test(login) ? login.toLowerCase() : null
}

async function getTwitchStreams(
    usernames: string[],
    { fetch, twitchClientId, twitchOauthToken }: StreamStatusDeps,
): Promise<Map<string, { isLive: boolean; viewers: number }> | null> {
    if (usernames.length === 0) return new Map()

    const params = new URLSearchParams(usernames.map((username) => ['user_login', username]))

    try {
        const response = await fetch(`https://api.twitch.tv/helix/streams?${params}`, {
            headers: { 'Client-ID': twitchClientId ?? '', Authorization: `Bearer ${twitchOauthToken}` },
            signal: AbortSignal.timeout(TWITCH_TIMEOUT_MS),
        })

        if (!response.ok) {
            // The body is only detail for the log line below, which already carries the status.
            const body = await response.text().catch(() => '')
            log.warn({ status: response.status, body: body.substring(0, 200) }, `Twitch API error ${response.status}`)
            return null
        }

        const data = twitchStreams.safeParse(await response.json())
        if (!data.success) {
            log.warn({ issue: z.prettifyError(data.error), logins: usernames.length }, 'Twitch API answered an unexpected shape')
            return null
        }
        const result = new Map<string, { isLive: boolean; viewers: number }>()

        for (const stream of data.data.data) {
            result.set(stream.user_login.toLowerCase(), {
                isLive: true,
                viewers: stream.viewer_count,
            })
        }

        return result
    } catch (err) {
        log.warn({ err }, 'Twitch API fetch failed')
        return null
    }
}

export async function processStreamStatus(dataRedis: StreamCache, overrides: Partial<StreamStatusDeps> = {}) {
    const deps = { ...defaultDeps, ...overrides }
    const { db } = deps
    if (!deps.twitchClientId || !deps.twitchOauthToken) {
        log.warn('TWITCH_CLIENT_ID or TWITCH_OAUTH_TOKEN is not set, skipping')
        return
    }

    log.debug('Checking stream statuses')

    const twitchLinks = await db
        .select({
            playerId: playerSocialLinks.playerId,
            link: playerSocialLinks.link,
        })
        .from(playerSocialLinks)
        .where(eq(playerSocialLinks.platform, 'TWITCH'))

    if (twitchLinks.length === 0) {
        log.info('No Twitch links found')
        await dataRedis.set(REDIS_KEY, JSON.stringify([]), 'EX', REDIS_TTL)
        return
    }

    const usernameMap = new Map<string, number>()
    for (const link of twitchLinks) {
        const username = twitchLogin(link.link)
        if (username) usernameMap.set(username, link.playerId)
    }

    const BATCH_SIZE = 100
    const usernames = Array.from(usernameMap.keys())
    const allStatuses = new Map<string, { playerId: number; isOnline: boolean; viewers: number }>()
    let failedBatches = 0

    for (let i = 0; i < usernames.length; i += BATCH_SIZE) {
        const batch = usernames.slice(i, i + BATCH_SIZE)
        const liveStreams = await getTwitchStreams(batch, deps)

        if (liveStreams === null) {
            failedBatches++
            log.error({ from: i, to: i + batch.length }, `Skipping batch ${i}-${i + batch.length} due to API error`)
            continue
        }

        for (const username of batch) {
            const playerId = usernameMap.get(username)!
            const status = liveStreams.get(username)
            allStatuses.set(username, {
                playerId,
                isOnline: status?.isLive ?? false,
                viewers: status?.viewers ?? 0,
            })
        }
    }

    // Twitch answering nothing (an expired token, an outage) is not "nobody is live":
    // the last good list stays until its TTL and the failed job is what raises the alarm.
    if (failedBatches > 0 && allStatuses.size === 0) {
        throw new Error(`All ${failedBatches} Twitch batches failed; ${REDIS_KEY} left untouched`)
    }

    const playerIds = Array.from(allStatuses.values()).map((s) => s.playerId)
    if (playerIds.length === 0) {
        await dataRedis.set(REDIS_KEY, JSON.stringify([]), 'EX', REDIS_TTL)
        return
    }

    const [playerRows, natRows] = await Promise.all([
        db
            .select({
                id: players.id,
                rosterName: players.rosterName,
                slug: players.slug,
                photo: players.photo,
                role: players.role,
            })
            .from(players)
            .where(inArray(players.id, playerIds)),
        db
            .select({
                playerId: playerNationalities.playerId,
                code: playerNationalities.countryCode,
            })
            .from(playerNationalities)
            .where(inArray(playerNationalities.playerId, playerIds)),
    ])

    const playerMap = new Map(playerRows.map((p) => [p.id, p]))
    const natMap = new Map<number, string[]>()
    for (const n of natRows) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push(n.code)
        natMap.set(n.playerId, arr)
    }

    const streamData = Array.from(allStatuses.entries())
        .map(([username, status]) => {
            const player = playerMap.get(status.playerId)
            return {
                username,
                viewerCount: status.viewers,
                player: player
                    ? {
                          rosterName: player.rosterName,
                          slug: player.slug,
                          photo: player.photo,
                          role: player.role,
                          nationalities: (natMap.get(player.id) ?? []).map((code) => ({ code })),
                      }
                    : null,
            }
        })
        .filter((s) => s.player !== null && s.viewerCount > 0)

    streamData.sort((a, b) => b.viewerCount - a.viewerCount)

    await dataRedis.set(REDIS_KEY, JSON.stringify(streamData), 'EX', REDIS_TTL)

    const liveCount = streamData.filter((s) => s.viewerCount > 0).length
    log.info({ streams: streamData.length, live: liveCount }, `Cached ${streamData.length} streams (${liveCount} live), TTL ${REDIS_TTL}s`)
}

export function createStreamStatusWorker(connection: ConnectionOptions, dataRedis: StreamCache) {
    return new Worker(QUEUE_NAMES.streamStatus, () => processStreamStatus(dataRedis), { connection, concurrency: 1 })
}
