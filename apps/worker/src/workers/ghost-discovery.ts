import { Worker } from 'bullmq'
import type { Redis } from 'ioredis'
import {
    db as defaultDb,
    summoners,
    matchInfo,
    matchList,
    deletedSummoners,
    linkEarlierMatches as defaultLinkEarlierMatches,
} from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { and, eq, gt, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { getLeagueEntriesByPuuid as defaultGetLeagueEntries } from '@prosbase/riot-api'
import type { RiotLeagueEntry } from '@prosbase/shared'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'

const log = createLogger('ghost-discovery')

const LOOKBACK_DAYS = 7
const MIN_APPEARANCES = 8
const MAX_PROMOTIONS_PER_CYCLE = 100
const RIOT_PARALLEL = 10
const PROMOTABLE_TIERS = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])
// Riot's match data gives every bot the puuid "BOT", so they would group into one candidate
// that the league endpoint rejects with 400 on every cycle.
const BOT_PUUID = 'BOT'
// The cycle runs every 10 minutes and the same below-Master accounts top the candidate list each
// time; without a pause they cost ~150 league lookups per cycle. Six hours still promotes an
// account that reaches Master the same day.
const BELOW_TIER_RECHECK_S = 6 * 60 * 60

export interface BelowTierMemory {
    recent: (puuids: string[]) => Promise<Set<string>>
    remember: (puuids: string[]) => Promise<void>
}

export function redisBelowTierMemory(redis: Pick<Redis, 'mget' | 'multi'>): BelowTierMemory {
    const key = (puuid: string) => `ghost-discovery:below-tier:${puuid}`
    return {
        recent: async (puuids) => {
            if (puuids.length === 0) return new Set()
            const hits = await redis.mget(puuids.map(key))
            return new Set(puuids.filter((_, index) => hits[index] !== null))
        },
        remember: async (puuids) => {
            if (puuids.length === 0) return
            const tx = redis.multi()
            for (const puuid of puuids) tx.set(key(puuid), '1', 'EX', BELOW_TIER_RECHECK_S)
            await tx.exec()
        },
    }
}

// Match ids carry the platform ("EUW1_123..."); summoners.region stores the short code.
const REGION_BY_PLATFORM = new Map(SUMMONER_REGIONS.map((region) => [region.region.toUpperCase(), region.code]))

export interface GhostDiscoveryDeps {
    db: Database
    getLeagueEntriesByPuuid: (
        puuid: string,
        region: string,
    ) => Promise<Pick<RiotLeagueEntry, 'queueType' | 'tier' | 'rank' | 'leaguePoints' | 'wins' | 'losses'>[]>
    linkEarlierMatches: (db: Database, puuids: string[]) => Promise<void>
    belowTierMemory: BelowTierMemory
}

const defaultDeps: Omit<GhostDiscoveryDeps, 'belowTierMemory'> = {
    db: defaultDb,
    getLeagueEntriesByPuuid: defaultGetLeagueEntries,
    linkEarlierMatches: defaultLinkEarlierMatches,
}

export async function processGhostDiscovery(deps: Partial<GhostDiscoveryDeps> & Pick<GhostDiscoveryDeps, 'belowTierMemory'>) {
    const { db, getLeagueEntriesByPuuid, linkEarlierMatches, belowTierMemory } = { ...defaultDeps, ...deps }
    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000)

    // Accounts that keep turning up in pro solo queue games but are not stored yet.
    // Repeat appearances are the signal: a one-off opponent says nothing, while an
    // account sharing games with pros again and again is worth a look.
    const candidates = await db
        .select({
            puuid: matchInfo.puuid,
            gameName: sql<string>`max(${matchInfo.gameName})`,
            tagLine: sql<string>`max(${matchInfo.tagLine})`,
            platform: sql<string>`max(split_part(${matchList.matchId}, '_', 1))`,
            appearances: sql<number>`count(*)::int`,
        })
        .from(matchInfo)
        .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
        .where(
            and(
                isNull(matchInfo.summonerId),
                isNotNull(matchInfo.puuid),
                ne(matchInfo.puuid, BOT_PUUID),
                isNotNull(matchInfo.gameName),
                gt(matchInfo.gameStartTime, since),
            ),
        )
        .groupBy(matchInfo.puuid)
        .having(sql`count(*) >= ${MIN_APPEARANCES}`)
        .orderBy(sql`count(*) DESC`)
        .limit(MAX_PROMOTIONS_PER_CYCLE * 4)

    if (candidates.length === 0) {
        log.info('No candidates above threshold')
        return
    }

    // summoner_id is only set when the row was written after the account was stored,
    // so older rows stay NULL for accounts we already know.
    const puuids = candidates.map((candidate) => candidate.puuid!).filter((puuid) => puuid && puuid !== BOT_PUUID)
    const [stored, deleted, checkedRecently] = await Promise.all([
        db.select({ id: summoners.id }).from(summoners).where(inArray(summoners.id, puuids)),
        db.select({ puuid: deletedSummoners.puuid }).from(deletedSummoners).where(inArray(deletedSummoners.puuid, puuids)),
        belowTierMemory.recent(puuids),
    ])
    const known = new Set([...stored.map((row) => row.id), ...deleted.map((row) => row.puuid), ...checkedRecently])

    const fresh = candidates.filter((candidate) => candidate.puuid && puuids.includes(candidate.puuid) && !known.has(candidate.puuid))

    if (fresh.length === 0) {
        log.info({ candidates: candidates.length }, `${candidates.length} candidates, all stored, deleted or checked in the last 6 hours`)
        return
    }

    type Row = typeof summoners.$inferInsert

    const rows: Row[] = []
    const belowTier: string[] = []
    let errors = 0

    for (const group of chunk(fresh, RIOT_PARALLEL)) {
        if (rows.length >= MAX_PROMOTIONS_PER_CYCLE) break
        const results = await Promise.allSettled(
            group.map(async (candidate) => {
                const region = REGION_BY_PLATFORM.get(candidate.platform?.toUpperCase() ?? '')
                if (!region) return null

                const entries = await getLeagueEntriesByPuuid(candidate.puuid!, region)
                const soloQueue = entries.find((entry) => entry.queueType === 'RANKED_SOLO_5x5')

                // A high-elo account is the whole point of the ghost list, and the tier
                // filter is what keeps it from silting up with ordinary ladder players.
                if (!soloQueue || !PROMOTABLE_TIERS.has(soloQueue.tier.toUpperCase())) return null

                return {
                    id: candidate.puuid!,
                    gameName: candidate.gameName,
                    tagLine: candidate.tagLine,
                    region,
                    rank: `${soloQueue.tier} ${soloQueue.rank}`,
                    leaguePoints: soloQueue.leaguePoints,
                    wins: soloQueue.wins,
                    losses: soloQueue.losses,
                    peakedRank: `${soloQueue.tier} ${soloQueue.rank}`,
                    peakedLp: soloQueue.leaguePoints,
                } satisfies Row
            }),
        )

        for (const [resultIndex, result] of results.entries()) {
            if (result.status === 'rejected') {
                errors++
                const candidate = group[resultIndex]!
                log.warn({ err: result.reason, puuid: candidate.puuid }, `${candidate.gameName}#${candidate.tagLine} failed`)
                continue
            }

            if (!result.value) {
                belowTier.push(group[resultIndex]!.puuid!)
                continue
            }

            rows.push(result.value)
        }
    }

    await belowTierMemory.remember(belowTier)

    if (rows.length > 0) {
        // Identity fields are left unset on purpose: identity_checked_at stays NULL, so
        // summoner-refresh fills in icon and level on its next identity pass for free.
        await db.insert(summoners).values(rows).onConflictDoNothing()
        await linkEarlierMatches(
            db,
            rows.map((row) => row.id),
        )
    }

    log.info(
        { candidates: candidates.length, new: fresh.length, promoted: rows.length, belowTier: belowTier.length, errors },
        `${candidates.length} candidates, ${fresh.length} new, ${rows.length} promoted, ${belowTier.length} below Master, ${errors} errors`,
    )
}

export function createGhostDiscoveryWorker(connection: Redis) {
    const belowTierMemory = redisBelowTierMemory(connection)
    return new Worker(QUEUE_NAMES.ghostDiscovery, () => processGhostDiscovery({ belowTierMemory }), { connection, ...SWEEP_WORKER_OPTIONS })
}
