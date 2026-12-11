import type { Database } from '@prosbase/db'
import type { RiotChallengerLeague } from '@prosbase/shared/api'
import type { RegionCode } from '@prosbase/shared/constants'
import type { ConnectionOptions } from 'bullmq'
import type { Redis } from 'ioredis'

import {
    db as defaultDb,
    linkEarlierMatches as defaultLinkEarlierMatches,
    refreshPlayerPeaks as defaultRefreshPlayerPeaks,
    deletedSummoners,
    keepHigherPeak,
    summoners,
} from '@prosbase/db'
import * as riot from '@prosbase/riot-api'
import { RANKS, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import { Worker } from 'bullmq'
import { inArray, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('leaderboard-update')

const LOOKUP_CHUNK = 1000
const UPSERT_CHUNK = 200
const NEW_ACCOUNT_PARALLEL = 12

export interface LeaderboardUpdateDeps {
    db: Database
    getAccountByPuuid: typeof riot.getAccountByPuuid
    getChallengerLeague: typeof riot.getChallengerLeague
    getGrandmasterLeague: typeof riot.getGrandmasterLeague
    getSummonerByPuuid: typeof riot.getSummonerByPuuid
    linkEarlierMatches: typeof defaultLinkEarlierMatches
    refreshPlayerPeaks: typeof defaultRefreshPlayerPeaks
}

type SummonerRow = typeof summoners.$inferInsert

const defaultDeps: LeaderboardUpdateDeps = {
    db: defaultDb,
    getAccountByPuuid: riot.getAccountByPuuid,
    getChallengerLeague: riot.getChallengerLeague,
    getGrandmasterLeague: riot.getGrandmasterLeague,
    getSummonerByPuuid: riot.getSummonerByPuuid,
    linkEarlierMatches: defaultLinkEarlierMatches,
    refreshPlayerPeaks: defaultRefreshPlayerPeaks,
}

interface Identity {
    gameName: string
    tagLine: string
}

type RankedEntry = RiotChallengerLeague['entries'][number] & {
    rankLabel: (typeof RANKS)[number]
}

export function createLeaderboardUpdateWorker(
    connection: ConnectionOptions,
    cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>
) {
    return new Worker(
        QUEUE_NAMES.leaderboard,
        () => processLeaderboardUpdate(cacheRedis),
        { connection, ...SWEEP_WORKER_OPTIONS }
    )
}

export async function dropLeaderboardResponseCache(
    cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>
) {
    const scan = cacheRedis.scanStream({
        count: 500,
        match: SHARED_REDIS_KEYS.leaderboardCachePattern,
    })

    for await (const keys of scan as AsyncIterable<string[]>) {
        if (keys.length > 0) await cacheRedis.unlink(...keys)
    }
}

export function onePerPuuid<T extends RankedEntry>(entries: T[]) {
    const byPuuid = new Map<string, T>()
    for (const entry of entries) {
        if (!entry.puuid) continue
        const kept = byPuuid.get(entry.puuid)
        if (
            !kept ||
            RANKS.indexOf(entry.rankLabel) >= RANKS.indexOf(kept.rankLabel)
        )
            byPuuid.set(entry.puuid, entry)
    }
    return [...byPuuid.values()]
}

export async function processLeaderboardUpdate(
    cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>,
    overrides: Partial<LeaderboardUpdateDeps> = {}
) {
    const deps = { ...defaultDeps, ...overrides }
    log.debug('Starting update cycle')

    const failedRegions: string[] = []

    for (const { code } of SUMMONER_REGIONS) {
        try {
            await updateRegion(code, deps)
        } catch (err) {
            failedRegions.push(code)
            log.error({ err, region: code }, `Update for ${code} failed`)
        }
    }

    await deps.refreshPlayerPeaks()

    if (failedRegions.length > 0) {
        throw new Error(
            `Leaderboard update failed for ${failedRegions.join(', ')}; cache left in place`
        )
    }

    await dropLeaderboardResponseCache(cacheRedis)
}

export function splitByKnown<T extends RankedEntry>(
    entries: T[],
    known: Map<string, Identity>,
    regionCode: RegionCode
) {
    const knownRows: SummonerRow[] = []
    const newEntries: T[] = []

    for (const entry of entries) {
        const identity = known.get(entry.puuid)
        if (identity) knownRows.push(ladderRow(entry, regionCode, identity))
        else newEntries.push(entry)
    }

    return { knownRows, newEntries }
}

async function dropDeleted(db: Database, entries: RankedEntry[]) {
    const deleted = new Set<string>()

    for (const ids of chunk(
        entries.map(entry => entry.puuid),
        LOOKUP_CHUNK
    )) {
        const rows = await db
            .select({ puuid: deletedSummoners.puuid })
            .from(deletedSummoners)
            .where(inArray(deletedSummoners.puuid, ids))

        for (const row of rows) deleted.add(row.puuid)
    }

    return entries.filter(entry => !deleted.has(entry.puuid))
}

async function fetchLadder(
    regionCode: RegionCode,
    deps: LeaderboardUpdateDeps
) {
    const [challenger, grandmaster] = await Promise.all([
        deps.getChallengerLeague(regionCode),
        deps.getGrandmasterLeague(regionCode),
    ])

    return onePerPuuid([
        ...challenger.entries.map(entry => ({
            ...entry,
            rankLabel: 'CHALLENGER I' as const,
        })),
        ...grandmaster.entries.map(entry => ({
            ...entry,
            rankLabel: 'GRANDMASTER I' as const,
        })),
    ])
}

async function fetchNewAccount(
    entry: RankedEntry,
    regionCode: RegionCode,
    deps: LeaderboardUpdateDeps
): Promise<SummonerRow> {
    const [account, summoner] = await Promise.all([
        deps.getAccountByPuuid(entry.puuid, regionCode),
        deps.getSummonerByPuuid(entry.puuid, regionCode),
    ])

    return {
        ...ladderRow(entry, regionCode, account),
        identityCheckedAt: new Date(),
        profileIcon: summoner.profileIconId,
        summonerLevel: summoner.summonerLevel,
    }
}

async function fetchNewAccounts(
    entries: RankedEntry[],
    regionCode: RegionCode,
    deps: LeaderboardUpdateDeps
) {
    const rows: SummonerRow[] = []
    let errors = 0

    for (const group of chunk(entries, NEW_ACCOUNT_PARALLEL)) {
        const results = await Promise.allSettled(
            group.map(entry => fetchNewAccount(entry, regionCode, deps))
        )

        for (const [index, result] of results.entries()) {
            if (result.status === 'fulfilled') {
                rows.push(result.value)
                continue
            }

            errors++
            const puuid = group[index]?.puuid
            log.warn(
                { err: result.reason, puuid, region: regionCode },
                `${regionCode}: new account ${puuid} failed`
            )
        }
    }

    return { errors, rows }
}

async function findKnown(db: Database, puuids: string[]) {
    const known = new Map<string, { gameName: string; tagLine: string }>()

    for (const ids of chunk(puuids, LOOKUP_CHUNK)) {
        const rows = await db
            .select({
                gameName: summoners.gameName,
                id: summoners.id,
                tagLine: summoners.tagLine,
            })
            .from(summoners)
            .where(inArray(summoners.id, ids))

        for (const row of rows) known.set(row.id, row)
    }

    return known
}

function ladderRow(
    entry: RankedEntry,
    regionCode: RegionCode,
    identity: Identity
): SummonerRow {
    return {
        gameName: identity.gameName,
        id: entry.puuid,
        leaguePoints: entry.leaguePoints,
        losses: entry.losses,
        peakedLp: entry.leaguePoints,
        peakedRank: entry.rankLabel,
        rank: entry.rankLabel,
        region: regionCode,
        tagLine: identity.tagLine,
        wins: entry.wins,
    }
}

async function updateRegion(
    regionCode: RegionCode,
    deps: LeaderboardUpdateDeps
) {
    const entries = await dropDeleted(
        deps.db,
        await fetchLadder(regionCode, deps)
    )
    const known = await findKnown(
        deps.db,
        entries.map(entry => entry.puuid)
    )
    const { knownRows, newEntries } = splitByKnown(entries, known, regionCode)
    const fresh = await fetchNewAccounts(newEntries, regionCode, deps)

    const rows = [...knownRows, ...fresh.rows]
    await upsertRows(deps.db, rows)
    await deps.linkEarlierMatches(
        deps.db,
        fresh.rows.map(row => row.id)
    )

    log.info(
        {
            errors: fresh.errors,
            new: fresh.rows.length,
            region: regionCode,
            upserted: rows.length,
        },
        `${regionCode}: ${rows.length} upserted (${fresh.rows.length} new), ${fresh.errors} errors`
    )
}

async function upsertRows(db: Database, rows: SummonerRow[]) {
    for (const group of chunk(rows, UPSERT_CHUNK)) {
        await db
            .insert(summoners)
            .values(group)
            .onConflictDoUpdate({
                set: {
                    leaguePoints: sql`excluded.league_points`,
                    losses: sql`excluded.losses`,
                    rank: sql`excluded.rank`,
                    region: sql`excluded.region`,
                    wins: sql`excluded.wins`,
                    ...keepHigherPeak,
                    updatedAt: new Date(),
                },
                target: summoners.id,
            })
    }
}
