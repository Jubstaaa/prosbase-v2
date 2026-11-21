import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import { db as defaultDb, players, playerSocialLinks, playerNationalities } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { eq, inArray } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import { z } from 'zod'
import { env } from '../runtime/env.ts'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES } from '../queues.ts'
import { twitchLogin } from '../stream-links.ts'

const log = createLogger('stream-status')

const TWITCH_TIMEOUT_MS = 10_000
// Helix accepts at most 100 user_login parameters per request.
const TWITCH_BATCH_SIZE = 100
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

interface StreamProfile {
    id: number
    rosterName: string | null
    slug: string
    photo: string | null
    role: string | null
}

// Helix lists only the channels that are live, so a login missing from the answer is offline.
// Returns null when Twitch did not answer usefully, which is not the same as nobody being live.
async function fetchLiveViewers(logins: string[], { fetch, twitchClientId, twitchOauthToken }: StreamStatusDeps) {
    const params = new URLSearchParams(logins.map((login) => ['user_login', login]))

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
            log.warn({ issue: z.prettifyError(data.error), logins: logins.length }, 'Twitch API answered an unexpected shape')
            return null
        }

        return new Map(data.data.data.map((stream) => [stream.user_login.toLowerCase(), stream.viewer_count]))
    } catch (err) {
        log.warn({ err }, 'Twitch API fetch failed')
        return null
    }
}

async function loadTwitchLogins(db: Database) {
    const links = await db
        .select({ playerId: playerSocialLinks.playerId, link: playerSocialLinks.link })
        .from(playerSocialLinks)
        .where(eq(playerSocialLinks.platform, 'TWITCH'))

    const playerIdByLogin = new Map<string, number>()
    let unreadable = 0
    for (const { playerId, link } of links) {
        const login = twitchLogin(link)
        if (login) playerIdByLogin.set(login, playerId)
        else unreadable++
    }
    return { linkCount: links.length, unreadable, playerIdByLogin }
}

async function collectViewers(logins: string[], deps: StreamStatusDeps) {
    const viewersByLogin = new Map<string, number>()
    let failedBatches = 0

    for (const [index, batch] of chunk(logins, TWITCH_BATCH_SIZE).entries()) {
        const live = await fetchLiveViewers(batch, deps)
        if (live === null) {
            failedBatches++
            const from = index * TWITCH_BATCH_SIZE
            log.error({ from, to: from + batch.length }, `Skipping batch ${from}-${from + batch.length} due to API error`)
            continue
        }
        for (const login of batch) viewersByLogin.set(login, live.get(login) ?? 0)
    }

    return { viewersByLogin, failedBatches }
}

async function loadProfiles(db: Database, playerIds: number[]) {
    const [profileRows, nationalityRows] = await Promise.all([
        db
            .select({ id: players.id, rosterName: players.rosterName, slug: players.slug, photo: players.photo, role: players.role })
            .from(players)
            .where(inArray(players.id, playerIds)),
        db
            .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
            .from(playerNationalities)
            .where(inArray(playerNationalities.playerId, playerIds)),
    ])

    const nationalities = new Map<number, string[]>()
    for (const { playerId, code } of nationalityRows) {
        const codes = nationalities.get(playerId) ?? []
        codes.push(code)
        nationalities.set(playerId, codes)
    }
    return { profiles: new Map(profileRows.map((profile) => [profile.id, profile])), nationalities }
}

interface StreamListInput {
    viewersByLogin: Map<string, number>
    playerIdByLogin: Map<string, number>
    profiles: Map<number, StreamProfile>
    nationalities: Map<number, string[]>
}

export function liveStreamList({ viewersByLogin, playerIdByLogin, profiles, nationalities }: StreamListInput) {
    return [...viewersByLogin]
        .flatMap(([username, viewerCount]) => {
            const playerId = playerIdByLogin.get(username)
            const profile = playerId === undefined ? undefined : profiles.get(playerId)
            if (!profile || viewerCount <= 0) return []

            const { rosterName, slug, photo, role } = profile
            const codes = nationalities.get(profile.id) ?? []
            return [{ username, viewerCount, player: { rosterName, slug, photo, role, nationalities: codes.map((code) => ({ code })) } }]
        })
        .sort((a, b) => b.viewerCount - a.viewerCount)
}

export async function processStreamStatus(dataRedis: StreamCache, overrides: Partial<StreamStatusDeps> = {}) {
    const deps = { ...defaultDeps, ...overrides }
    if (!deps.twitchClientId || !deps.twitchOauthToken) {
        log.warn('TWITCH_CLIENT_ID or TWITCH_OAUTH_TOKEN is not set, skipping')
        return
    }

    log.debug('Checking stream statuses')
    const publish = (list: unknown[]) => dataRedis.set(REDIS_KEY, JSON.stringify(list), 'EX', REDIS_TTL)

    const { linkCount, unreadable, playerIdByLogin } = await loadTwitchLogins(deps.db)
    if (linkCount === 0) {
        log.info('No Twitch links found')
        await publish([])
        return
    }
    // Every link failing to parse means the links changed shape, not that nobody streams.
    if (unreadable === linkCount) {
        log.warn({ links: linkCount, unreadable }, `None of ${linkCount} Twitch links could be read as a channel`)
    }

    const { viewersByLogin, failedBatches } = await collectViewers([...playerIdByLogin.keys()], deps)

    // Twitch answering nothing (an expired token, an outage) is not "nobody is live":
    // the last good list stays until its TTL and the failed job is what raises the alarm.
    if (failedBatches > 0 && viewersByLogin.size === 0) {
        throw new Error(`All ${failedBatches} Twitch batches failed; ${REDIS_KEY} left untouched`)
    }

    const playerIds = [...new Set([...viewersByLogin.keys()].flatMap((login) => playerIdByLogin.get(login) ?? []))]
    const streams =
        playerIds.length === 0 ? [] : liveStreamList({ viewersByLogin, playerIdByLogin, ...(await loadProfiles(deps.db, playerIds)) })
    await publish(streams)
    // A partial Twitch failure still publishes what answered; the counts say how complete it is.
    log.info(
        { streams: streams.length, unreadableLinks: unreadable, failedBatches },
        `Cached ${streams.length} live streams, TTL ${REDIS_TTL}s (${unreadable} unreadable links, ${failedBatches} failed Twitch batches)`,
    )
}

export function createStreamStatusWorker(connection: ConnectionOptions, dataRedis: StreamCache) {
    return new Worker(QUEUE_NAMES.streamStatus, () => processStreamStatus(dataRedis), { connection, concurrency: 1 })
}
