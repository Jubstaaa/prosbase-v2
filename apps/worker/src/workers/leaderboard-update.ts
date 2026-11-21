import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import {
    db as defaultDb,
    keepHigherPeak,
    linkEarlierMatches as defaultLinkEarlierMatches,
    refreshPlayerPeaks as defaultRefreshPlayerPeaks,
    summoners,
} from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { inArray, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import type { Redis } from 'ioredis'
import * as riot from '@prosbase/riot-api'
import { RANKS, SHARED_REDIS_KEYS, SUMMONER_REGIONS } from '@prosbase/shared'
import type { RiotChallengerLeague, SummonerRegionCode } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'

const log = createLogger('leaderboard-update')

const LOOKUP_CHUNK = 1000
const UPSERT_CHUNK = 200
const NEW_ACCOUNT_PARALLEL = 12

type SummonerRow = typeof summoners.$inferInsert

export interface LeaderboardUpdateDeps {
    db: Database
    getChallengerLeague: typeof riot.getChallengerLeague
    getGrandmasterLeague: typeof riot.getGrandmasterLeague
    getAccountByPuuid: typeof riot.getAccountByPuuid
    getSummonerByPuuid: typeof riot.getSummonerByPuuid
    linkEarlierMatches: typeof defaultLinkEarlierMatches
    refreshPlayerPeaks: typeof defaultRefreshPlayerPeaks
}

const defaultDeps: LeaderboardUpdateDeps = {
    db: defaultDb,
    getChallengerLeague: riot.getChallengerLeague,
    getGrandmasterLeague: riot.getGrandmasterLeague,
    getAccountByPuuid: riot.getAccountByPuuid,
    getSummonerByPuuid: riot.getSummonerByPuuid,
    linkEarlierMatches: defaultLinkEarlierMatches,
    refreshPlayerPeaks: defaultRefreshPlayerPeaks,
}

async function findKnown(db: Database, puuids: string[]) {
    const known = new Map<string, { gameName: string; tagLine: string }>()

    for (const ids of chunk(puuids, LOOKUP_CHUNK)) {
        const rows = await db
            .select({
                id: summoners.id,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
            })
            .from(summoners)
            .where(inArray(summoners.id, ids))

        for (const row of rows) known.set(row.id, row)
    }

    return known
}

// Identity is only written when the row is inserted. On a known account the values
// here are a snapshot read at the start of the region, and writing them back would undo
// a rename summoner-refresh saved in the meantime.
async function upsertRows(db: Database, rows: SummonerRow[]) {
    for (const group of chunk(rows, UPSERT_CHUNK)) {
        await db
            .insert(summoners)
            .values(group)
            .onConflictDoUpdate({
                target: summoners.id,
                set: {
                    region: sql`excluded.region`,
                    rank: sql`excluded.rank`,
                    leaguePoints: sql`excluded.league_points`,
                    wins: sql`excluded.wins`,
                    losses: sql`excluded.losses`,
                    ...keepHigherPeak,
                    updatedAt: new Date(),
                },
            })
    }
}

type RankedEntry = RiotChallengerLeague['entries'][number] & { rankLabel: (typeof RANKS)[number] }

// A puuid can briefly appear in both tiers while Riot settles a promotion. The higher tier
// wins whatever order the ladders arrive in, since the player has already reached it; within
// one tier the later entry wins. One row per puuid also keeps the bulk upsert from touching
// the same row twice, which Postgres rejects outright.
export function onePerPuuid<T extends RankedEntry>(entries: T[]) {
    const byPuuid = new Map<string, T>()
    for (const entry of entries) {
        if (!entry.puuid) continue
        const kept = byPuuid.get(entry.puuid)
        if (!kept || RANKS.indexOf(entry.rankLabel) >= RANKS.indexOf(kept.rankLabel)) byPuuid.set(entry.puuid, entry)
    }
    return [...byPuuid.values()]
}

async function fetchLadder(regionCode: SummonerRegionCode, deps: LeaderboardUpdateDeps) {
    const [challenger, grandmaster] = await Promise.all([deps.getChallengerLeague(regionCode), deps.getGrandmasterLeague(regionCode)])

    return onePerPuuid([
        ...challenger.entries.map((entry) => ({ ...entry, rankLabel: 'CHALLENGER I' as const })),
        ...grandmaster.entries.map((entry) => ({ ...entry, rankLabel: 'GRANDMASTER I' as const })),
    ])
}

interface Identity {
    gameName: string
    tagLine: string
}

// Found on this region's ladder, so this is where the account plays now, even if the
// stored region predates a transfer.
function ladderRow(entry: RankedEntry, regionCode: SummonerRegionCode, identity: Identity): SummonerRow {
    return {
        id: entry.puuid,
        gameName: identity.gameName,
        tagLine: identity.tagLine,
        region: regionCode,
        rank: entry.rankLabel,
        leaguePoints: entry.leaguePoints,
        wins: entry.wins,
        losses: entry.losses,
        peakedLp: entry.leaguePoints,
        peakedRank: entry.rankLabel,
    }
}

// Rank, LP and W/L already come inside the league entry. Riot is only needed for
// identity (name, icon, level), so known puuids skip the API entirely.
export function splitByKnown<T extends RankedEntry>(entries: T[], known: Map<string, Identity>, regionCode: SummonerRegionCode) {
    const knownRows: SummonerRow[] = []
    const newEntries: T[] = []

    for (const entry of entries) {
        const identity = known.get(entry.puuid)
        if (identity) knownRows.push(ladderRow(entry, regionCode, identity))
        else newEntries.push(entry)
    }

    return { knownRows, newEntries }
}

async function fetchNewAccount(entry: RankedEntry, regionCode: SummonerRegionCode, deps: LeaderboardUpdateDeps): Promise<SummonerRow> {
    const [account, summoner] = await Promise.all([
        deps.getAccountByPuuid(entry.puuid, regionCode),
        deps.getSummonerByPuuid(entry.puuid, regionCode),
    ])

    return {
        ...ladderRow(entry, regionCode, account),
        profileIcon: summoner.profileIconId,
        summonerLevel: summoner.summonerLevel,
        identityCheckedAt: new Date(),
    }
}

async function fetchNewAccounts(entries: RankedEntry[], regionCode: SummonerRegionCode, deps: LeaderboardUpdateDeps) {
    const rows: SummonerRow[] = []
    let errors = 0

    for (const group of chunk(entries, NEW_ACCOUNT_PARALLEL)) {
        const results = await Promise.allSettled(group.map((entry) => fetchNewAccount(entry, regionCode, deps)))

        for (const [index, result] of results.entries()) {
            if (result.status === 'fulfilled') {
                rows.push(result.value)
                continue
            }

            errors++
            const puuid = group[index]!.puuid
            log.warn({ err: result.reason, region: regionCode, puuid }, `${regionCode}: new account ${puuid} failed`)
        }
    }

    return { rows, errors }
}

async function updateRegion(regionCode: SummonerRegionCode, deps: LeaderboardUpdateDeps) {
    const entries = await fetchLadder(regionCode, deps)
    const known = await findKnown(
        deps.db,
        entries.map((entry) => entry.puuid),
    )
    const { knownRows, newEntries } = splitByKnown(entries, known, regionCode)
    const fresh = await fetchNewAccounts(newEntries, regionCode, deps)

    const rows = [...knownRows, ...fresh.rows]
    await upsertRows(deps.db, rows)
    await deps.linkEarlierMatches(
        deps.db,
        fresh.rows.map((row) => row.id),
    )

    log.info(
        { region: regionCode, upserted: rows.length, new: fresh.rows.length, errors: fresh.errors },
        `${regionCode}: ${rows.length} upserted (${fresh.rows.length} new), ${fresh.errors} errors`,
    )
}

export async function processLeaderboardUpdate(
    cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>,
    overrides: Partial<LeaderboardUpdateDeps> = {},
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
        throw new Error(`Leaderboard update failed for ${failedRegions.join(', ')}; cache left in place`)
    }

    await dropLeaderboardResponseCache(cacheRedis)
}

export async function dropLeaderboardResponseCache(cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>) {
    const scan = cacheRedis.scanStream({ match: SHARED_REDIS_KEYS.leaderboardCachePattern, count: 500 })
    // ioredis types the stream as a plain Readable; a SCAN stream emits one array of keys per batch.
    for await (const keys of scan as AsyncIterable<string[]>) {
        if (keys.length > 0) await cacheRedis.unlink(...keys)
    }
}

export function createLeaderboardUpdateWorker(connection: ConnectionOptions, cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>) {
    return new Worker(QUEUE_NAMES.leaderboard, () => processLeaderboardUpdate(cacheRedis), { connection, ...SWEEP_WORKER_OPTIONS })
}
