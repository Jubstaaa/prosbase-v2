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
import { findSoloQueue, rankLabel } from './ranked.ts'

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

type SummonerRow = typeof summoners.$inferInsert
type LeagueEntry = Awaited<ReturnType<GhostDiscoveryDeps['getLeagueEntriesByPuuid']>>[number]

interface Candidate {
    puuid: string
    gameName: string
    tagLine: string
    platform: string | null
}

// Accounts that keep turning up in pro solo queue games but are not stored yet.
// Repeat appearances are the signal: a one-off opponent says nothing, while an
// account sharing games with pros again and again is worth a look.
async function findCandidates(db: Database): Promise<Candidate[]> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
    const rows = await db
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

    // Repeats the query's puuid filter so the type narrows and the bot can never reach Riot.
    return rows.flatMap(({ puuid, ...rest }) => (puuid && puuid !== BOT_PUUID ? [{ ...rest, puuid }] : []))
}

// summoner_id is only set when the row was written after the account was stored,
// so older rows stay NULL for accounts we already know.
async function findKnown(db: Database, belowTierMemory: BelowTierMemory, puuids: string[]) {
    const [stored, deleted, checkedRecently] = await Promise.all([
        db.select({ id: summoners.id }).from(summoners).where(inArray(summoners.id, puuids)),
        db.select({ puuid: deletedSummoners.puuid }).from(deletedSummoners).where(inArray(deletedSummoners.puuid, puuids)),
        belowTierMemory.recent(puuids),
    ])
    return new Set([...stored.map((row) => row.id), ...deleted.map((row) => row.puuid), ...checkedRecently])
}

// A high-elo account is the whole point of the ghost list, and the tier filter is what
// keeps it from silting up with ordinary ladder players.
export function promotionRow(candidate: Candidate, region: string, entries: LeagueEntry[]): SummonerRow | null {
    const soloQueue = findSoloQueue(entries)
    if (!soloQueue || !PROMOTABLE_TIERS.has(soloQueue.tier.toUpperCase())) return null

    return {
        id: candidate.puuid,
        gameName: candidate.gameName,
        tagLine: candidate.tagLine,
        region,
        rank: rankLabel(soloQueue),
        leaguePoints: soloQueue.leaguePoints,
        wins: soloQueue.wins,
        losses: soloQueue.losses,
        peakedRank: rankLabel(soloQueue),
        peakedLp: soloQueue.leaguePoints,
    }
}

async function checkCandidate(candidate: Candidate, getLeagueEntriesByPuuid: GhostDiscoveryDeps['getLeagueEntriesByPuuid']) {
    const region = REGION_BY_PLATFORM.get(candidate.platform?.toUpperCase() ?? '')
    if (!region) return 'unknown-platform' as const
    return promotionRow(candidate, region, await getLeagueEntriesByPuuid(candidate.puuid, region))
}

async function checkCandidates(fresh: Candidate[], getLeagueEntriesByPuuid: GhostDiscoveryDeps['getLeagueEntriesByPuuid']) {
    const rows: SummonerRow[] = []
    const belowTier: string[] = []
    let errors = 0
    let unknownPlatform = 0

    for (const group of chunk(fresh, RIOT_PARALLEL)) {
        if (rows.length >= MAX_PROMOTIONS_PER_CYCLE) break
        const results = await Promise.allSettled(group.map((candidate) => checkCandidate(candidate, getLeagueEntriesByPuuid)))

        for (const [index, result] of results.entries()) {
            const candidate = group[index]!
            if (result.status === 'rejected') {
                errors++
                log.warn({ err: result.reason, puuid: candidate.puuid }, `${candidate.gameName}#${candidate.tagLine} failed`)
            } else if (result.value === 'unknown-platform') {
                unknownPlatform++
            } else if (result.value) {
                rows.push(result.value)
            } else {
                belowTier.push(candidate.puuid)
            }
        }
    }

    return { rows, belowTier, errors, unknownPlatform }
}

// Identity fields are left unset on purpose: identity_checked_at stays NULL, so
// summoner-refresh fills in icon and level on its next identity pass for free.
async function promote(rows: SummonerRow[], { db, linkEarlierMatches }: Pick<GhostDiscoveryDeps, 'db' | 'linkEarlierMatches'>) {
    if (rows.length === 0) return
    await db.insert(summoners).values(rows).onConflictDoNothing()
    await linkEarlierMatches(
        db,
        rows.map((row) => row.id),
    )
}

export async function processGhostDiscovery(overrides: Partial<GhostDiscoveryDeps> & Pick<GhostDiscoveryDeps, 'belowTierMemory'>) {
    const deps = { ...defaultDeps, ...overrides }

    const candidates = await findCandidates(deps.db)
    if (candidates.length === 0) {
        log.info('No candidates above threshold')
        return
    }

    const known = await findKnown(
        deps.db,
        deps.belowTierMemory,
        candidates.map((candidate) => candidate.puuid),
    )
    const fresh = candidates.filter((candidate) => !known.has(candidate.puuid))
    if (fresh.length === 0) {
        log.info({ candidates: candidates.length }, `${candidates.length} candidates, all stored, deleted or checked in the last 6 hours`)
        return
    }

    const { rows, belowTier, errors, unknownPlatform } = await checkCandidates(fresh, deps.getLeagueEntriesByPuuid)
    await deps.belowTierMemory.remember(belowTier)
    await promote(rows, deps)

    log.info(
        { candidates: candidates.length, new: fresh.length, promoted: rows.length, belowTier: belowTier.length, unknownPlatform, errors },
        `${candidates.length} candidates, ${fresh.length} new, ${rows.length} promoted, ${belowTier.length} below Master, ${unknownPlatform} on an unknown platform, ${errors} errors`,
    )
}

export function createGhostDiscoveryWorker(connection: Redis) {
    const belowTierMemory = redisBelowTierMemory(connection)
    return new Worker(QUEUE_NAMES.ghostDiscovery, () => processGhostDiscovery({ belowTierMemory }), { connection, ...SWEEP_WORKER_OPTIONS })
}
