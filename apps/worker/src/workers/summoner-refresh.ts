import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import type { Redis } from 'ioredis'
import { db, keepHigherPeak, summoners, summonerNameChangeLogs } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { desc, inArray, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { getAccountByPuuid, getActiveRegion, getLeagueEntriesByPuuid, getSummonerByPuuid, isRiotNotFound } from '@prosbase/riot-api'
import type { RiotLeagueEntry } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'
import { nextRankState } from './summoner-refresh.utils.ts'

const log = createLogger('summoner-refresh')

const RANK_BATCH_SIZE = 600
const IDENTITY_BATCH_SIZE = 60
const RIOT_PARALLEL = 30
const UPSERT_CHUNK = 200
const IDENTITY_MIN_AGE_MS = 3 * 60 * 60 * 1000
const IDENTITY_MAX_AGE_MS = 6 * 60 * 60 * 1000
// Transfer lookups hit account-v1 too, the same bucket the identity checks spend from,
// so a run of empty league answers must not be able to turn into hundreds of them.
const ACTIVE_REGION_BUDGET = 40
const FAILURES_BEFORE_SKIP = 3
const STREAK_TTL_SECONDS = 24 * 60 * 60

export interface SummonerRefreshDeps {
    db: Database
    dataRedis: Pick<Redis, 'incr' | 'expire' | 'unlink'>
    getAccountByPuuid: typeof getAccountByPuuid
    getActiveRegion: typeof getActiveRegion
    getLeagueEntriesByPuuid: typeof getLeagueEntriesByPuuid
    getSummonerByPuuid: typeof getSummonerByPuuid
}

const defaultDeps: Omit<SummonerRefreshDeps, 'dataRedis'> = {
    db,
    getAccountByPuuid,
    getActiveRegion,
    getLeagueEntriesByPuuid,
    getSummonerByPuuid,
}

const emptyStreakKey = (puuid: string) => `summoner-refresh:empty:${puuid}`
const failureStreakKey = (puuid: string) => `summoner-refresh:failures:${puuid}`

// Streaks live in Redis because a row is seen once per pass over the table; the TTL
// drops a streak whose row stopped coming back.
async function bumpStreak(dataRedis: SummonerRefreshDeps['dataRedis'], key: string) {
    const streak = await dataRedis.incr(key)
    await dataRedis.expire(key, STREAK_TTL_SECONDS)
    return streak
}

function findSoloQueue(entries: RiotLeagueEntry[]) {
    return entries.find((entry) => entry.queueType === 'RANKED_SOLO_5x5')
}

// Accounts that get checked in the same pass would otherwise come due together
// forever, and account-v1 is the tightest bucket on the key (1000:60 per regional
// group). A per-puuid offset gives every account its own phase inside the window,
// so the sweep stays spread out instead of arriving as one wave.
function identityMaxAge(puuid: string) {
    let hash = 0
    for (let index = 0; index < puuid.length; index++) {
        hash = (hash * 31 + puuid.charCodeAt(index)) % 1000003
    }

    return IDENTITY_MIN_AGE_MS + (hash % (IDENTITY_MAX_AGE_MS - IDENTITY_MIN_AGE_MS))
}

function upsertSummoners(db: Database, rows: (typeof summoners.$inferInsert)[]) {
    return db
        .insert(summoners)
        .values(rows)
        .onConflictDoUpdate({
            target: summoners.id,
            set: {
                gameName: sql`excluded.game_name`,
                tagLine: sql`excluded.tag_line`,
                profileIcon: sql`excluded.profile_icon`,
                summonerLevel: sql`excluded.summoner_level`,
                region: sql`excluded.region`,
                rank: sql`excluded.rank`,
                leaguePoints: sql`excluded.league_points`,
                wins: sql`excluded.wins`,
                losses: sql`excluded.losses`,
                ...keepHigherPeak,
                identityCheckedAt: sql`excluded.identity_checked_at`,
                updatedAt: new Date(),
            },
        })
}

export async function processSummonerRefresh(deps: Partial<SummonerRefreshDeps> & Pick<SummonerRefreshDeps, 'dataRedis'>) {
    const { db, dataRedis, getAccountByPuuid, getActiveRegion, getLeagueEntriesByPuuid, getSummonerByPuuid } = { ...defaultDeps, ...deps }

    // Two independent staleness goals need two independent queues. Ranking by
    // updated_at alone starves the Challenger and Grandmaster rows, because the
    // leaderboard sync touches their updated_at every 5 minutes and they never reach
    // the head of this queue — so their identity would never be re-checked.
    const [rankBatch, identityBatch] = await Promise.all([
        db
            .select()
            .from(summoners)
            .orderBy(sql`${summoners.updatedAt} ASC NULLS FIRST`, desc(summoners.leaguePoints))
            .limit(RANK_BATCH_SIZE),
        db
            .select()
            .from(summoners)
            .where(
                sql`${summoners.identityCheckedAt} IS NULL OR ${summoners.identityCheckedAt} < now() - make_interval(secs => ${IDENTITY_MIN_AGE_MS / 1000})`,
            )
            .orderBy(sql`${summoners.identityCheckedAt} ASC NULLS FIRST`)
            .limit(IDENTITY_BATCH_SIZE),
    ])

    const batchById = new Map([...rankBatch, ...identityBatch].map((row) => [row.id, row]))
    const batch = [...batchById.values()]

    if (batch.length === 0) {
        log.debug('No summoners found')
        return
    }

    type Row = typeof summoners.$inferInsert

    // The identity queue goes first so the rank batch cannot spend the budget that
    // exists for the rows waiting longest.
    const identityDue = new Set(
        [...new Set([...identityBatch, ...rankBatch].map((row) => row.id))]
            .filter((id) => {
                const checkedAt = batchById.get(id)!.identityCheckedAt
                return !checkedAt || Date.now() - checkedAt.getTime() > identityMaxAge(id)
            })
            .slice(0, IDENTITY_BATCH_SIZE),
    )

    const rows: Row[] = []
    const staleIds: string[] = []
    const settledStreakKeys: string[] = []
    let activeRegionBudget = ACTIVE_REGION_BUDGET
    let identityChecks = 0
    let errors = 0

    const processSummoner = async (summonerRow: (typeof batch)[number]): Promise<Row> => {
        let region = summonerRow.region
        let entries = await getLeagueEntriesByPuuid(summonerRow.id, region)
        let soloQueue = findSoloQueue(entries)
        let emptyStreak = 0

        // An account that had a rank and now has none on its stored platform has
        // either dropped out of ranked or transferred. summoner-v4 still answers on
        // the old platform after a transfer, so ask account-v1 where it plays now.
        // Out of budget, the row keeps its rank and is looked at again next pass.
        if (!soloQueue && summonerRow.rank && activeRegionBudget > 0) {
            activeRegionBudget--
            const activeRegion = await getActiveRegion(summonerRow.id, region)

            if (activeRegion && activeRegion !== region) {
                region = activeRegion
                entries = await getLeagueEntriesByPuuid(summonerRow.id, region)
                soloQueue = findSoloQueue(entries)
            }

            if (!soloQueue) emptyStreak = await bumpStreak(dataRedis, emptyStreakKey(summonerRow.id))
        }

        let identity: { gameName: string; tagLine: string; profileIcon: number | null; summonerLevel: number | null } | null = null

        if (identityDue.has(summonerRow.id)) {
            const [account, summoner] = await Promise.all([
                getAccountByPuuid(summonerRow.id, region),
                getSummonerByPuuid(summonerRow.id, region),
            ])

            identity = {
                gameName: account.gameName,
                tagLine: account.tagLine,
                profileIcon: summoner.profileIconId,
                summonerLevel: summoner.summonerLevel,
            }

            identityChecks++
        }

        const next = nextRankState(summonerRow, soloQueue, emptyStreak)
        if (next.rank !== summonerRow.rank || soloQueue) settledStreakKeys.push(emptyStreakKey(summonerRow.id))

        return {
            id: summonerRow.id,
            gameName: identity?.gameName ?? summonerRow.gameName,
            tagLine: identity?.tagLine ?? summonerRow.tagLine,
            profileIcon: identity ? identity.profileIcon : summonerRow.profileIcon,
            summonerLevel: identity ? identity.summonerLevel : summonerRow.summonerLevel,
            region,
            rank: next.rank,
            leaguePoints: next.leaguePoints,
            wins: next.wins,
            losses: next.losses,
            peakedRank: next.rank,
            peakedLp: next.leaguePoints,
            identityCheckedAt: identity ? new Date() : summonerRow.identityCheckedAt,
        }
    }

    for (const group of chunk(batch, RIOT_PARALLEL)) {
        const results = await Promise.allSettled(group.map(processSummoner))

        for (const [resultIndex, result] of results.entries()) {
            const summonerRow = group[resultIndex]!

            if (result.status === 'fulfilled') {
                rows.push(result.value)
                settledStreakKeys.push(failureStreakKey(summonerRow.id))
                continue
            }

            errors++
            const error = result.reason as Error

            // Keep a row that cannot be refreshed from blocking the queue head forever:
            // a vanished puuid at once, any other failure after it has kept repeating.
            if (isRiotNotFound(error) || (await bumpStreak(dataRedis, failureStreakKey(summonerRow.id))) >= FAILURES_BEFORE_SKIP) {
                staleIds.push(summonerRow.id)
                settledStreakKeys.push(failureStreakKey(summonerRow.id))
            }

            log.warn(
                { err: error, summonerId: summonerRow.id, region: summonerRow.region },
                `${summonerRow.gameName}#${summonerRow.tagLine} (${summonerRow.region}) failed`,
            )
        }
    }

    const saved: Row[] = []

    for (const group of chunk(rows, UPSERT_CHUNK)) {
        try {
            await upsertSummoners(db, group)
            saved.push(...group)
        } catch (chunkError) {
            log.warn({ err: chunkError, rows: group.length }, `Chunk of ${group.length} failed, saving row by row`)

            // One bad row must not throw away the whole chunk, or the same rows stay
            // at the head of the queue and fail every batch.
            for (const row of group) {
                try {
                    await upsertSummoners(db, [row])
                    saved.push(row)
                } catch (error) {
                    errors++
                    log.error(
                        { err: error, summonerId: row.id, region: row.region },
                        `${row.gameName}#${row.tagLine} (${row.region}) save failed`,
                    )
                }
            }
        }
    }

    // Built from saved rows only: a change logged for a row that failed to save
    // would be logged again when the next identity check sees the old name still stored.
    const nameChanges = saved.flatMap((row) => {
        const before = batchById.get(row.id)!
        if (row.gameName === before.gameName && row.tagLine === before.tagLine) return []

        return [
            {
                summonerId: row.id,
                oldGameName: before.gameName,
                oldTagLine: before.tagLine,
                newGameName: row.gameName,
                newTagLine: row.tagLine,
            },
        ]
    })

    if (nameChanges.length > 0) {
        await db.insert(summonerNameChangeLogs).values(nameChanges)
    }

    if (staleIds.length > 0) {
        // Stamping both columns is what keeps a vanished puuid from pinning the head of
        // either queue: updated_at alone would leave identity_checked_at NULL, and the
        // identity query would hand the same dead rows back every batch.
        await db.update(summoners).set({ updatedAt: new Date(), identityCheckedAt: new Date() }).where(inArray(summoners.id, staleIds))
    }

    if (settledStreakKeys.length > 0) await dataRedis.unlink(...settledStreakKeys)

    // A batch every 10 seconds: debug, or it would outnumber every other worker line.
    log.debug(
        { updated: rows.length, identityChecks, nameChanges: nameChanges.length, errors },
        `Batch finished: ${rows.length} updated, ${identityChecks} identity checks, ${nameChanges.length} name changes, ${errors} errors`,
    )
}

export function createSummonerRefreshWorker(connection: ConnectionOptions, deps: Pick<SummonerRefreshDeps, 'dataRedis'>) {
    return new Worker(QUEUE_NAMES.summonerRefresh, () => processSummonerRefresh(deps), { connection, ...SWEEP_WORKER_OPTIONS })
}
