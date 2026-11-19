import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import {
    db as defaultDb,
    summoners,
    matchInfo,
    matchList,
    deletedSummoners,
    linkEarlierMatches as defaultLinkEarlierMatches,
} from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { and, eq, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { getLeagueEntriesByPuuid as defaultGetLeagueEntries } from '@prosbase/riot-api'
import type { RiotLeagueEntry } from '@prosbase/types'
import { SUMMONER_REGIONS } from '@prosbase/types'
import { createLogger } from '../logger.ts'

const log = createLogger('ghost-discovery')

const LOOKBACK_DAYS = 7
const MIN_APPEARANCES = 8
const MAX_PROMOTIONS_PER_CYCLE = 100
const RIOT_PARALLEL = 10
const PROMOTABLE_TIERS = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

// Match ids carry the platform ("EUW1_123..."); summoners.region stores the short code.
const REGION_BY_PLATFORM = new Map(SUMMONER_REGIONS.map((region) => [region.region.toUpperCase(), region.code]))

export interface GhostDiscoveryDeps {
    db: Database
    getLeagueEntriesByPuuid: (
        puuid: string,
        region: string,
    ) => Promise<Pick<RiotLeagueEntry, 'queueType' | 'tier' | 'rank' | 'leaguePoints' | 'wins' | 'losses'>[]>
    linkEarlierMatches: (db: Database, puuids: string[]) => Promise<void>
}

const defaultDeps: GhostDiscoveryDeps = {
    db: defaultDb,
    getLeagueEntriesByPuuid: defaultGetLeagueEntries,
    linkEarlierMatches: defaultLinkEarlierMatches,
}

export async function processGhostDiscovery(deps: Partial<GhostDiscoveryDeps> = {}) {
    const { db, getLeagueEntriesByPuuid, linkEarlierMatches } = { ...defaultDeps, ...deps }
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
    const puuids = candidates.map((candidate) => candidate.puuid!).filter(Boolean)
    const [stored, deleted] = await Promise.all([
        db.select({ id: summoners.id }).from(summoners).where(inArray(summoners.id, puuids)),
        db.select({ puuid: deletedSummoners.puuid }).from(deletedSummoners).where(inArray(deletedSummoners.puuid, puuids)),
    ])
    const known = new Set([...stored.map((row) => row.id), ...deleted.map((row) => row.puuid)])

    const fresh = candidates.filter((candidate) => candidate.puuid && !known.has(candidate.puuid))

    if (fresh.length === 0) {
        log.info({ candidates: candidates.length }, `${candidates.length} candidates, all already stored or deleted`)
        return
    }

    type Row = typeof summoners.$inferInsert

    const rows: Row[] = []
    let belowTier = 0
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
                belowTier++
                continue
            }

            rows.push(result.value)
        }
    }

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
        { candidates: candidates.length, new: fresh.length, promoted: rows.length, belowTier, errors },
        `${candidates.length} candidates, ${fresh.length} new, ${rows.length} promoted, ${belowTier} below Master, ${errors} errors`,
    )
}

export function createGhostDiscoveryWorker(connection: ConnectionOptions) {
    return new Worker('ghost-discovery', () => processGhostDiscovery(), {
        connection,
        concurrency: 1,
        lockDuration: 600000,
        lockRenewTime: 300000,
    })
}
