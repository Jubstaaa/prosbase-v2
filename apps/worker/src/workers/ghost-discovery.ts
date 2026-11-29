import type { Database } from '@prosbase/db'
import type { RiotLeagueEntry } from '@prosbase/shared/api'
import type { Redis } from 'ioredis'

import {
    db as defaultDb,
    linkEarlierMatches as defaultLinkEarlierMatches,
    deletedSummoners,
    matchInfo,
    matchList,
    summoners,
} from '@prosbase/db'
import { getLeagueEntriesByPuuid as defaultGetLeagueEntries } from '@prosbase/riot-api'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { Worker } from 'bullmq'
import { and, eq, gt, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'
import { createLogger } from '../runtime/logger.ts'
import { findSoloQueue, rankLabel } from './ranked.ts'

const log = createLogger('ghost-discovery')

const LOOKBACK_DAYS = 7
const MIN_APPEARANCES = 8
const MAX_PROMOTIONS_PER_CYCLE = 100
const RIOT_PARALLEL = 10
const PROMOTABLE_TIERS = new Set(['CHALLENGER', 'GRANDMASTER', 'MASTER'])

const BOT_PUUID = 'BOT'

const BELOW_TIER_RECHECK_S = 6 * 60 * 60

export interface BelowTierMemory {
    recent: (puuids: string[]) => Promise<Set<string>>
    remember: (puuids: string[]) => Promise<void>
}

export function redisBelowTierMemory(
    redis: Pick<Redis, 'mget' | 'multi'>
): BelowTierMemory {
    const key = (puuid: string) => `ghost-discovery:below-tier:${puuid}`
    return {
        recent: async puuids => {
            if (puuids.length === 0) return new Set()
            const hits = await redis.mget(puuids.map(key))
            return new Set(puuids.filter((_, index) => hits[index] !== null))
        },
        remember: async puuids => {
            if (puuids.length === 0) return
            const tx = redis.multi()
            for (const puuid of puuids)
                tx.set(key(puuid), '1', 'EX', BELOW_TIER_RECHECK_S)
            await tx.exec()
        },
    }
}

const REGION_BY_PLATFORM = new Map(
    SUMMONER_REGIONS.map(region => [region.region.toUpperCase(), region.code])
)

export interface GhostDiscoveryDeps {
    belowTierMemory: BelowTierMemory
    db: Database
    getLeagueEntriesByPuuid: (
        puuid: string,
        region: string
    ) => Promise<
        Pick<
            RiotLeagueEntry,
            'leaguePoints' | 'losses' | 'queueType' | 'rank' | 'tier' | 'wins'
        >[]
    >
    linkEarlierMatches: (db: Database, puuids: string[]) => Promise<void>
}

const defaultDeps: Omit<GhostDiscoveryDeps, 'belowTierMemory'> = {
    db: defaultDb,
    getLeagueEntriesByPuuid: defaultGetLeagueEntries,
    linkEarlierMatches: defaultLinkEarlierMatches,
}

interface Candidate {
    gameName: string
    platform: null | string
    puuid: string
    tagLine: string
}
type LeagueEntry = Awaited<
    ReturnType<GhostDiscoveryDeps['getLeagueEntriesByPuuid']>
>[number]

type SummonerRow = typeof summoners.$inferInsert

export function createGhostDiscoveryWorker(connection: Redis) {
    const belowTierMemory = redisBelowTierMemory(connection)
    return new Worker(
        QUEUE_NAMES.ghostDiscovery,
        () => processGhostDiscovery({ belowTierMemory }),
        { connection, ...SWEEP_WORKER_OPTIONS }
    )
}

export async function processGhostDiscovery(
    overrides: Partial<GhostDiscoveryDeps> &
        Pick<GhostDiscoveryDeps, 'belowTierMemory'>
) {
    const deps = { ...defaultDeps, ...overrides }

    const candidates = await findCandidates(deps.db)
    if (candidates.length === 0) {
        log.info('No candidates above threshold')
        return
    }

    const known = await findKnown(
        deps.db,
        deps.belowTierMemory,
        candidates.map(candidate => candidate.puuid)
    )
    const fresh = candidates.filter(candidate => !known.has(candidate.puuid))
    if (fresh.length === 0) {
        log.info(
            { candidates: candidates.length },
            `${candidates.length} candidates, all stored, deleted or checked in the last 6 hours`
        )
        return
    }

    const { belowTier, errors, rows, unknownPlatform } = await checkCandidates(
        fresh,
        deps.getLeagueEntriesByPuuid
    )
    await deps.belowTierMemory.remember(belowTier)
    await promote(rows, deps)

    log.info(
        {
            belowTier: belowTier.length,
            candidates: candidates.length,
            errors,
            new: fresh.length,
            promoted: rows.length,
            unknownPlatform,
        },
        `${candidates.length} candidates, ${fresh.length} new, ${rows.length} promoted, ${belowTier.length} below Master, ${unknownPlatform} on an unknown platform, ${errors} errors`
    )
}

export function promotionRow(
    candidate: Candidate,
    region: string,
    entries: LeagueEntry[]
): null | SummonerRow {
    const soloQueue = findSoloQueue(entries)
    if (!soloQueue || !PROMOTABLE_TIERS.has(soloQueue.tier.toUpperCase()))
        return null

    return {
        gameName: candidate.gameName,
        id: candidate.puuid,
        leaguePoints: soloQueue.leaguePoints,
        losses: soloQueue.losses,
        peakedLp: soloQueue.leaguePoints,
        peakedRank: rankLabel(soloQueue),
        rank: rankLabel(soloQueue),
        region,
        tagLine: candidate.tagLine,
        wins: soloQueue.wins,
    }
}

async function checkCandidate(
    candidate: Candidate,
    getLeagueEntriesByPuuid: GhostDiscoveryDeps['getLeagueEntriesByPuuid']
) {
    const region = REGION_BY_PLATFORM.get(
        candidate.platform?.toUpperCase() ?? ''
    )
    if (!region) return 'unknown-platform' as const
    return promotionRow(
        candidate,
        region,
        await getLeagueEntriesByPuuid(candidate.puuid, region)
    )
}

async function checkCandidates(
    fresh: Candidate[],
    getLeagueEntriesByPuuid: GhostDiscoveryDeps['getLeagueEntriesByPuuid']
) {
    const rows: SummonerRow[] = []
    const belowTier: string[] = []
    let errors = 0
    let unknownPlatform = 0

    for (const group of chunk(fresh, RIOT_PARALLEL)) {
        if (rows.length >= MAX_PROMOTIONS_PER_CYCLE) break
        const results = await Promise.allSettled(
            group.map(candidate =>
                checkCandidate(candidate, getLeagueEntriesByPuuid)
            )
        )

        for (const [index, result] of results.entries()) {
            const candidate = group[index]
            if (candidate === undefined) continue
            if (result.status === 'rejected') {
                errors++
                log.warn(
                    { err: result.reason, puuid: candidate.puuid },
                    `${candidate.gameName}#${candidate.tagLine} failed`
                )
            } else if (result.value === 'unknown-platform') {
                unknownPlatform++
            } else if (result.value) {
                rows.push(result.value)
            } else {
                belowTier.push(candidate.puuid)
            }
        }
    }

    return { belowTier, errors, rows, unknownPlatform }
}

async function findCandidates(db: Database): Promise<Candidate[]> {
    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
    const rows = await db
        .select({
            appearances: sql<number>`count(*)::int`,
            gameName: sql<string>`max(${matchInfo.gameName})`,
            platform: sql<string>`max(split_part(${matchList.matchId}, '_', 1))`,
            puuid: matchInfo.puuid,
            tagLine: sql<string>`max(${matchInfo.tagLine})`,
        })
        .from(matchInfo)
        .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
        .where(
            and(
                isNull(matchInfo.summonerId),
                isNotNull(matchInfo.puuid),
                ne(matchInfo.puuid, BOT_PUUID),
                isNotNull(matchInfo.gameName),
                gt(matchInfo.gameStartTime, since)
            )
        )
        .groupBy(matchInfo.puuid)
        .having(sql`count(*) >= ${MIN_APPEARANCES}`)
        .orderBy(sql`count(*) DESC`)
        .limit(MAX_PROMOTIONS_PER_CYCLE * 4)

    return rows.flatMap(({ puuid, ...rest }) =>
        puuid && puuid !== BOT_PUUID ? [{ ...rest, puuid }] : []
    )
}

async function findKnown(
    db: Database,
    belowTierMemory: BelowTierMemory,
    puuids: string[]
) {
    const [stored, deleted, checkedRecently] = await Promise.all([
        db
            .select({ id: summoners.id })
            .from(summoners)
            .where(inArray(summoners.id, puuids)),
        db
            .select({ puuid: deletedSummoners.puuid })
            .from(deletedSummoners)
            .where(inArray(deletedSummoners.puuid, puuids)),
        belowTierMemory.recent(puuids),
    ])
    return new Set([
        ...stored.map(row => row.id),
        ...deleted.map(row => row.puuid),
        ...checkedRecently,
    ])
}

async function promote(
    rows: SummonerRow[],
    {
        db,
        linkEarlierMatches,
    }: Pick<GhostDiscoveryDeps, 'db' | 'linkEarlierMatches'>
) {
    if (rows.length === 0) return
    await db.insert(summoners).values(rows).onConflictDoNothing()
    await linkEarlierMatches(
        db,
        rows.map(row => row.id)
    )
}
