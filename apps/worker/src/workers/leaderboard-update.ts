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
import type { RiotChallengerLeague } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'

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

export async function processLeaderboardUpdate(
    cacheRedis: Pick<Redis, 'scanStream' | 'unlink'>,
    overrides: Partial<LeaderboardUpdateDeps> = {},
) {
    const { db, getChallengerLeague, getGrandmasterLeague, getAccountByPuuid, getSummonerByPuuid, linkEarlierMatches, refreshPlayerPeaks } =
        {
            ...defaultDeps,
            ...overrides,
        }
    log.debug('Starting update cycle')

    const failedRegions: string[] = []

    for (const region of SUMMONER_REGIONS) {
        try {
            const [challenger, grandmaster] = await Promise.all([getChallengerLeague(region.code), getGrandmasterLeague(region.code)])

            const entries = onePerPuuid([
                ...challenger.entries.map((entry) => ({ ...entry, rankLabel: 'CHALLENGER I' as const })),
                ...grandmaster.entries.map((entry) => ({ ...entry, rankLabel: 'GRANDMASTER I' as const })),
            ])

            // Rank, LP and W/L already come inside the league entry. Riot is only needed
            // for identity (name, icon, level), so known puuids skip the API entirely.
            const known = await findKnown(
                db,
                entries.map((entry) => entry.puuid),
            )

            const rows: SummonerRow[] = []
            const newEntries: typeof entries = []

            for (const entry of entries) {
                const existing = known.get(entry.puuid)

                if (!existing) {
                    newEntries.push(entry)
                    continue
                }

                rows.push({
                    id: entry.puuid,
                    gameName: existing.gameName,
                    tagLine: existing.tagLine,
                    // Found on this region's ladder, so this is where it plays now,
                    // even if the stored region predates a transfer.
                    region: region.code,
                    rank: entry.rankLabel,
                    leaguePoints: entry.leaguePoints,
                    wins: entry.wins,
                    losses: entry.losses,
                    peakedLp: entry.leaguePoints,
                    peakedRank: entry.rankLabel,
                })
            }

            let errors = 0
            const newIds: string[] = []

            for (const group of chunk(newEntries, NEW_ACCOUNT_PARALLEL)) {
                const results = await Promise.allSettled(
                    group.map(async (entry) => {
                        const [account, summoner] = await Promise.all([
                            getAccountByPuuid(entry.puuid, region.region),
                            getSummonerByPuuid(entry.puuid, region.region),
                        ])

                        return {
                            id: entry.puuid,
                            gameName: account.gameName,
                            tagLine: account.tagLine,
                            profileIcon: summoner.profileIconId,
                            summonerLevel: summoner.summonerLevel,
                            region: region.code,
                            rank: entry.rankLabel,
                            leaguePoints: entry.leaguePoints,
                            wins: entry.wins,
                            losses: entry.losses,
                            peakedLp: entry.leaguePoints,
                            peakedRank: entry.rankLabel,
                            identityCheckedAt: new Date(),
                        } satisfies SummonerRow
                    }),
                )

                for (const [resultIndex, result] of results.entries()) {
                    if (result.status === 'fulfilled') {
                        rows.push(result.value)
                        newIds.push(result.value.id)
                        continue
                    }

                    errors++
                    log.warn(
                        { err: result.reason, region: region.code, puuid: group[resultIndex]!.puuid },
                        `${region.code}: new account ${group[resultIndex]!.puuid} failed`,
                    )
                }
            }

            await upsertRows(db, rows)
            await linkEarlierMatches(db, newIds)

            log.info(
                { region: region.code, upserted: rows.length, new: newEntries.length - errors, errors },
                `${region.code}: ${rows.length} upserted (${newEntries.length - errors} new), ${errors} errors`,
            )
        } catch (err) {
            failedRegions.push(region.code)
            log.error({ err, region: region.code }, `Update for ${region.code} failed`)
        }
    }

    await refreshPlayerPeaks()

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
    return new Worker('leaderboard-update', () => processLeaderboardUpdate(cacheRedis), {
        connection,
        concurrency: 1,
        lockDuration: 600000,
        lockRenewTime: 300000,
    })
}
