import type { Database } from '@prosbase/db'
import type { ConnectionOptions } from 'bullmq'

import {
    db,
    keepHigherPeak,
    summonerNameChangeLogs,
    summoners,
} from '@prosbase/db'
import {
    getAccountByPuuid,
    getActiveRegion,
    getLeagueEntriesByPuuid,
    getSummonerByPuuid,
    isRiotNotFound,
} from '@prosbase/riot-api'
import { Worker } from 'bullmq'
import { desc, inArray, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'

import type {
    RankState,
    RefreshPlan,
    RowOutcome,
    SummonerRow,
} from './summoner-refresh.utils.ts'

import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'
import { insertChunked } from '../runtime/insert-chunked.ts'
import { createLogger } from '../runtime/logger.ts'
import { findSoloQueue } from './ranked.ts'
import {
    emptyStreakKey,
    failureStreakKey,
    findNameChanges,
    IDENTITY_BATCH_SIZE,
    IDENTITY_MIN_AGE_MS,
    nextRankState,
    planBatch,
    summarisePass,
} from './summoner-refresh.utils.ts'

const log = createLogger('summoner-refresh')

const RANK_BATCH_SIZE = 600
const RIOT_PARALLEL = 30
const UPSERT_CHUNK = 200

const ACTIVE_REGION_BUDGET = 40
const FAILURES_BEFORE_SKIP = 3
const STREAK_TTL_SECONDS = 24 * 60 * 60

export interface SummonerRefreshDeps {
    dataRedis: StreakStore
    db: Database
    getAccountByPuuid: typeof getAccountByPuuid
    getActiveRegion: typeof getActiveRegion
    getLeagueEntriesByPuuid: typeof getLeagueEntriesByPuuid
    getSummonerByPuuid: typeof getSummonerByPuuid
}

interface StreakStore {
    multi(): StreakTransaction
    unlink(...keys: string[]): Promise<number>
}

interface StreakTransaction {
    exec(): Promise<[Error | null, unknown][] | null>
    expire(key: string, seconds: number): StreakTransaction
    incr(key: string): StreakTransaction
}

const defaultDeps: Omit<SummonerRefreshDeps, 'dataRedis'> = {
    db,
    getAccountByPuuid,
    getActiveRegion,
    getLeagueEntriesByPuuid,
    getSummonerByPuuid,
}

interface Identity {
    gameName: string
    profileIcon: null | number
    summonerLevel: null | number
    tagLine: string
}

interface RowContext {
    deps: SummonerRefreshDeps
    identityDue: Set<string>
    transferLookups: LookupBudget
}

type StoredSummoner = typeof summoners.$inferSelect

class LookupBudget {
    constructor(private left: number) {}

    take(): boolean {
        if (this.left <= 0) return false
        this.left--
        return true
    }
}

export function createSummonerRefreshWorker(
    connection: ConnectionOptions,
    deps: Pick<SummonerRefreshDeps, 'dataRedis'>
) {
    return new Worker(
        QUEUE_NAMES.summonerRefresh,
        () => processSummonerRefresh(deps),
        { connection, ...SWEEP_WORKER_OPTIONS }
    )
}

export async function processSummonerRefresh(
    overrides: Partial<SummonerRefreshDeps> &
        Pick<SummonerRefreshDeps, 'dataRedis'>
) {
    const deps = { ...defaultDeps, ...overrides }

    const plan = planBatch(await loadBatches(deps.db), Date.now())
    if (plan.batch.length === 0) {
        log.debug('No summoners found')
        return
    }

    const { saved, settled } = await saveRefreshed(
        await refreshAll(plan, deps),
        deps
    )
    const pass = summarisePass(settled)
    const nameChanges = await recordNameChanges(deps.db, saved, plan.byId)
    await markStale(deps.db, pass.staleIds)
    if (pass.settledKeys.length > 0)
        await deps.dataRedis.unlink(...pass.settledKeys)

    const errors = pass.failures

    log.debug(
        {
            errors,
            identityChecks: pass.identityChecks,
            nameChanges,
            updated: pass.rows.length,
        },
        `Batch finished: ${pass.rows.length} updated, ${pass.identityChecks} identity checks, ${nameChanges} name changes, ${errors} errors`
    )
}

async function bumpStreak(store: StreakStore, key: string): Promise<number> {
    const replies = await store
        .multi()
        .incr(key)
        .expire(key, STREAK_TTL_SECONDS)
        .exec()
    const [error, streak] = replies?.[0] ?? [
        new Error(`Streak transaction for ${key} was discarded`),
        null,
    ]
    if (error) throw error
    if (typeof streak !== 'number')
        throw new TypeError(`INCR ${key} answered ${String(streak)}`)
    return streak
}

async function failedOutcome(
    stored: StoredSummoner,
    error: unknown,
    dataRedis: StreakStore
): Promise<RowOutcome> {
    const stale =
        isRiotNotFound(error) || (await hasFailedTooOften(stored.id, dataRedis))

    log.warn(
        { err: error, region: stored.region, summonerId: stored.id },
        `${stored.gameName}#${stored.tagLine} (${stored.region}) failed`
    )
    return { puuid: stored.id, stale, status: 'failed' }
}

async function fetchIdentity(
    puuid: string,
    region: string,
    deps: SummonerRefreshDeps
): Promise<Identity> {
    const [account, summoner] = await Promise.all([
        deps.getAccountByPuuid(puuid, region),
        deps.getSummonerByPuuid(puuid, region),
    ])
    return {
        gameName: account.gameName,
        profileIcon: summoner.profileIconId,
        summonerLevel: summoner.summonerLevel,
        tagLine: account.tagLine,
    }
}

async function fetchRankedState(
    stored: StoredSummoner,
    { deps, transferLookups }: RowContext
) {
    let region = stored.region
    let soloQueue = findSoloQueue(
        await deps.getLeagueEntriesByPuuid(stored.id, region)
    )

    if (soloQueue || !stored.rank || !transferLookups.take())
        return { emptyStreak: 0, region, soloQueue }

    const activeRegion = await deps.getActiveRegion(stored.id, region)
    if (activeRegion && activeRegion !== region) {
        region = activeRegion
        soloQueue = findSoloQueue(
            await deps.getLeagueEntriesByPuuid(stored.id, region)
        )
    }

    const emptyStreak = soloQueue
        ? 0
        : await bumpStreak(deps.dataRedis, emptyStreakKey(stored.id))
    return { emptyStreak, region, soloQueue }
}

async function hasFailedTooOften(
    puuid: string,
    dataRedis: StreakStore
): Promise<boolean> {
    try {
        return (
            (await bumpStreak(dataRedis, failureStreakKey(puuid))) >=
            FAILURES_BEFORE_SKIP
        )
    } catch (error) {
        log.warn(
            { err: error, summonerId: puuid },
            `Failure streak for ${puuid} could not be counted`
        )
        return false
    }
}

async function loadBatches(db: Database) {
    const [rankBatch, identityBatch] = await Promise.all([
        db
            .select()
            .from(summoners)
            .orderBy(
                sql`${summoners.updatedAt} ASC NULLS FIRST`,
                desc(summoners.leaguePoints)
            )
            .limit(RANK_BATCH_SIZE),
        db
            .select()
            .from(summoners)
            .where(
                sql`${summoners.identityCheckedAt} IS NULL OR ${summoners.identityCheckedAt} < now() - make_interval(secs => ${IDENTITY_MIN_AGE_MS / 1000})`
            )
            .orderBy(sql`${summoners.identityCheckedAt} ASC NULLS FIRST`)
            .limit(IDENTITY_BATCH_SIZE),
    ])
    return { identityBatch, rankBatch }
}

async function markStale(db: Database, staleIds: string[]) {
    if (staleIds.length === 0) return
    await db
        .update(summoners)
        .set({ identityCheckedAt: new Date(), updatedAt: new Date() })
        .where(inArray(summoners.id, staleIds))
}

async function recordNameChanges(
    db: Database,
    saved: SummonerRow[],
    before: Map<string, StoredSummoner>
) {
    const nameChanges = findNameChanges(saved, before)
    if (nameChanges.length > 0)
        await db.insert(summonerNameChangeLogs).values(nameChanges)
    return nameChanges.length
}

async function refreshAll(
    plan: RefreshPlan<StoredSummoner>,
    deps: SummonerRefreshDeps
): Promise<RowOutcome[]> {
    const ctx: RowContext = {
        deps,
        identityDue: plan.identityDue,
        transferLookups: new LookupBudget(ACTIVE_REGION_BUDGET),
    }
    const outcomes: RowOutcome[] = []

    for (const group of chunk(plan.batch, RIOT_PARALLEL)) {
        const results = await Promise.allSettled(
            group.map(stored => refreshOne(stored, ctx))
        )

        for (const [index, result] of results.entries()) {
            const member = group[index]
            if (member === undefined) continue
            outcomes.push(
                result.status === 'fulfilled'
                    ? result.value
                    : await failedOutcome(member, result.reason, deps.dataRedis)
            )
        }
    }

    return outcomes
}

function refreshedRow(
    stored: StoredSummoner,
    region: string,
    next: RankState,
    identity: Identity | null
): SummonerRow {
    return {
        gameName: identity?.gameName ?? stored.gameName,
        id: stored.id,
        identityCheckedAt: identity ? new Date() : stored.identityCheckedAt,
        leaguePoints: next.leaguePoints,
        losses: next.losses,
        peakedLp: next.leaguePoints,
        peakedRank: next.rank,
        profileIcon: identity ? identity.profileIcon : stored.profileIcon,
        rank: next.rank,
        region,
        summonerLevel: identity ? identity.summonerLevel : stored.summonerLevel,
        tagLine: identity?.tagLine ?? stored.tagLine,
        wins: next.wins,
    }
}

async function refreshOne(
    stored: StoredSummoner,
    ctx: RowContext
): Promise<RowOutcome> {
    const { emptyStreak, region, soloQueue } = await fetchRankedState(
        stored,
        ctx
    )
    const identity = ctx.identityDue.has(stored.id)
        ? await fetchIdentity(stored.id, region, ctx.deps)
        : null
    const next = nextRankState(stored, soloQueue, emptyStreak)

    return {
        emptyStreakSettled:
            next.rank !== stored.rank || soloQueue !== undefined,
        identityChecked: identity !== null,
        puuid: stored.id,
        row: refreshedRow(stored, region, next, identity),
        status: 'refreshed',
    }
}

async function saveRefreshed(
    outcomes: RowOutcome[],
    deps: SummonerRefreshDeps
) {
    const rows = outcomes.flatMap(outcome =>
        outcome.status === 'refreshed' ? [outcome.row] : []
    )
    const saved = await insertChunked({
        chunkSize: UPSERT_CHUNK,
        identify: row => ({ region: row.region, summonerId: row.id }),
        insert: batch => upsertSummoners(deps.db, batch),
        log,
        rows,
        what: 'Summoners',
    })

    const savedIds = new Set(saved.map(row => row.id))
    const settled = await Promise.all(
        outcomes.map(outcome =>
            outcome.status === 'refreshed' && !savedIds.has(outcome.puuid)
                ? unsavedOutcome(outcome.puuid, deps.dataRedis)
                : Promise.resolve(outcome)
        )
    )
    return { saved, settled }
}

async function unsavedOutcome(
    puuid: string,
    dataRedis: StreakStore
): Promise<RowOutcome> {
    return {
        puuid,
        stale: await hasFailedTooOften(puuid, dataRedis),
        status: 'failed',
    }
}

function upsertSummoners(db: Database, rows: SummonerRow[]) {
    return db
        .insert(summoners)
        .values(rows)
        .onConflictDoUpdate({
            set: {
                gameName: sql`excluded.game_name`,
                leaguePoints: sql`excluded.league_points`,
                losses: sql`excluded.losses`,
                profileIcon: sql`excluded.profile_icon`,
                rank: sql`excluded.rank`,
                region: sql`excluded.region`,
                summonerLevel: sql`excluded.summoner_level`,
                tagLine: sql`excluded.tag_line`,
                wins: sql`excluded.wins`,
                ...keepHigherPeak,
                identityCheckedAt: sql`excluded.identity_checked_at`,
                updatedAt: new Date(),
            },
            target: summoners.id,
        })
}
