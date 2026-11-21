import { Worker } from 'bullmq'
import type { ConnectionOptions } from 'bullmq'
import { db, keepHigherPeak, summoners, summonerNameChangeLogs } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import { desc, inArray, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit'
import { getAccountByPuuid, getActiveRegion, getLeagueEntriesByPuuid, getSummonerByPuuid, isRiotNotFound } from '@prosbase/riot-api'
import { insertChunked } from '../runtime/insert-chunked.ts'
import { createLogger } from '../runtime/logger.ts'
import { QUEUE_NAMES, SWEEP_WORKER_OPTIONS } from '../queues.ts'
import { findSoloQueue } from './ranked.ts'
import {
    IDENTITY_BATCH_SIZE,
    IDENTITY_MIN_AGE_MS,
    emptyStreakKey,
    failureStreakKey,
    findNameChanges,
    nextRankState,
    planBatch,
    summarisePass,
} from './summoner-refresh.utils.ts'
import type { RankState, RefreshPlan, RowOutcome, SummonerRow } from './summoner-refresh.utils.ts'

const log = createLogger('summoner-refresh')

const RANK_BATCH_SIZE = 600
const RIOT_PARALLEL = 30
const UPSERT_CHUNK = 200
// Transfer lookups hit account-v1 too, the same bucket the identity checks spend from,
// so a run of empty league answers must not be able to turn into hundreds of them.
const ACTIVE_REGION_BUDGET = 40
const FAILURES_BEFORE_SKIP = 3
const STREAK_TTL_SECONDS = 24 * 60 * 60

interface StreakTransaction {
    incr(key: string): StreakTransaction
    expire(key: string, seconds: number): StreakTransaction
    exec(): Promise<[Error | null, unknown][] | null>
}

interface StreakStore {
    multi(): StreakTransaction
    unlink(...keys: string[]): Promise<number>
}

export interface SummonerRefreshDeps {
    db: Database
    dataRedis: StreakStore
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

type StoredSummoner = typeof summoners.$inferSelect

interface Identity {
    gameName: string
    tagLine: string
    profileIcon: number | null
    summonerLevel: number | null
}

// Streaks live in Redis because a row is seen once per pass over the table; the TTL
// drops a streak whose row stopped coming back. One transaction keeps a bump to a
// single round trip and never leaves a counter without its TTL.
async function bumpStreak(store: StreakStore, key: string): Promise<number> {
    const replies = await store.multi().incr(key).expire(key, STREAK_TTL_SECONDS).exec()
    const [error, streak] = replies?.[0] ?? [new Error(`Streak transaction for ${key} was discarded`), null]
    if (error) throw error
    if (typeof streak !== 'number') throw new Error(`INCR ${key} answered ${String(streak)}`)
    return streak
}

class LookupBudget {
    constructor(private left: number) {}

    take(): boolean {
        if (this.left <= 0) return false
        this.left--
        return true
    }
}

function upsertSummoners(db: Database, rows: SummonerRow[]) {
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

// Two independent staleness goals need two independent queues. Ranking by
// updated_at alone starves the Challenger and Grandmaster rows, because the
// leaderboard sync touches their updated_at every 5 minutes and they never reach
// the head of this queue — so their identity would never be re-checked.
async function loadBatches(db: Database) {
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
    return { rankBatch, identityBatch }
}

interface RowContext {
    deps: SummonerRefreshDeps
    identityDue: Set<string>
    transferLookups: LookupBudget
}

async function fetchRankedState(stored: StoredSummoner, { deps, transferLookups }: RowContext) {
    let region = stored.region
    let soloQueue = findSoloQueue(await deps.getLeagueEntriesByPuuid(stored.id, region))

    // An account that had a rank and now has none on its stored platform has
    // either dropped out of ranked or transferred. summoner-v4 still answers on
    // the old platform after a transfer, so ask account-v1 where it plays now.
    // Out of budget, the row keeps its rank and is looked at again next pass.
    if (soloQueue || !stored.rank || !transferLookups.take()) return { region, soloQueue, emptyStreak: 0 }

    const activeRegion = await deps.getActiveRegion(stored.id, region)
    if (activeRegion && activeRegion !== region) {
        region = activeRegion
        soloQueue = findSoloQueue(await deps.getLeagueEntriesByPuuid(stored.id, region))
    }

    const emptyStreak = soloQueue ? 0 : await bumpStreak(deps.dataRedis, emptyStreakKey(stored.id))
    return { region, soloQueue, emptyStreak }
}

async function fetchIdentity(puuid: string, region: string, deps: SummonerRefreshDeps): Promise<Identity> {
    const [account, summoner] = await Promise.all([deps.getAccountByPuuid(puuid, region), deps.getSummonerByPuuid(puuid, region)])
    return {
        gameName: account.gameName,
        tagLine: account.tagLine,
        profileIcon: summoner.profileIconId,
        summonerLevel: summoner.summonerLevel,
    }
}

function refreshedRow(stored: StoredSummoner, region: string, next: RankState, identity: Identity | null): SummonerRow {
    return {
        id: stored.id,
        gameName: identity?.gameName ?? stored.gameName,
        tagLine: identity?.tagLine ?? stored.tagLine,
        profileIcon: identity ? identity.profileIcon : stored.profileIcon,
        summonerLevel: identity ? identity.summonerLevel : stored.summonerLevel,
        region,
        rank: next.rank,
        leaguePoints: next.leaguePoints,
        wins: next.wins,
        losses: next.losses,
        peakedRank: next.rank,
        peakedLp: next.leaguePoints,
        identityCheckedAt: identity ? new Date() : stored.identityCheckedAt,
    }
}

async function refreshOne(stored: StoredSummoner, ctx: RowContext): Promise<RowOutcome> {
    const { region, soloQueue, emptyStreak } = await fetchRankedState(stored, ctx)
    const identity = ctx.identityDue.has(stored.id) ? await fetchIdentity(stored.id, region, ctx.deps) : null
    const next = nextRankState(stored, soloQueue, emptyStreak)

    return {
        puuid: stored.id,
        status: 'refreshed',
        row: refreshedRow(stored, region, next, identity),
        identityChecked: identity !== null,
        emptyStreakSettled: next.rank !== stored.rank || soloQueue !== undefined,
    }
}

// Keep a row that cannot be refreshed or saved from blocking the queue head forever:
// a vanished puuid at once, any other failure after it has kept repeating. A counter that
// cannot be reached leaves the row in the queue rather than costing the whole pass.
async function hasFailedTooOften(puuid: string, dataRedis: StreakStore): Promise<boolean> {
    try {
        return (await bumpStreak(dataRedis, failureStreakKey(puuid))) >= FAILURES_BEFORE_SKIP
    } catch (error) {
        log.warn({ err: error, summonerId: puuid }, `Failure streak for ${puuid} could not be counted`)
        return false
    }
}

async function failedOutcome(stored: StoredSummoner, error: unknown, dataRedis: StreakStore): Promise<RowOutcome> {
    const stale = isRiotNotFound(error) || (await hasFailedTooOften(stored.id, dataRedis))

    log.warn({ err: error, summonerId: stored.id, region: stored.region }, `${stored.gameName}#${stored.tagLine} (${stored.region}) failed`)
    return { puuid: stored.id, status: 'failed', stale }
}

// insertChunked has already logged why the row did not save.
async function unsavedOutcome(puuid: string, dataRedis: StreakStore): Promise<RowOutcome> {
    return { puuid, status: 'failed', stale: await hasFailedTooOften(puuid, dataRedis) }
}

async function saveRefreshed(outcomes: RowOutcome[], deps: SummonerRefreshDeps) {
    const rows = outcomes.flatMap((outcome) => (outcome.status === 'refreshed' ? [outcome.row] : []))
    const saved = await insertChunked({
        log,
        what: 'Summoners',
        identify: (row) => ({ summonerId: row.id, region: row.region }),
        rows,
        chunkSize: UPSERT_CHUNK,
        insert: (batch) => upsertSummoners(deps.db, batch),
    })

    // Streaks are settled and rows given up on from what was saved, not from what Riot answered.
    const savedIds = new Set(saved.map((row) => row.id))
    const settled = await Promise.all(
        outcomes.map((outcome) =>
            outcome.status === 'refreshed' && !savedIds.has(outcome.puuid)
                ? unsavedOutcome(outcome.puuid, deps.dataRedis)
                : Promise.resolve(outcome),
        ),
    )
    return { saved, settled }
}

async function refreshAll(plan: RefreshPlan<StoredSummoner>, deps: SummonerRefreshDeps): Promise<RowOutcome[]> {
    const ctx: RowContext = { deps, identityDue: plan.identityDue, transferLookups: new LookupBudget(ACTIVE_REGION_BUDGET) }
    const outcomes: RowOutcome[] = []

    for (const group of chunk(plan.batch, RIOT_PARALLEL)) {
        const results = await Promise.allSettled(group.map((stored) => refreshOne(stored, ctx)))

        for (const [index, result] of results.entries()) {
            outcomes.push(result.status === 'fulfilled' ? result.value : await failedOutcome(group[index]!, result.reason, deps.dataRedis))
        }
    }

    return outcomes
}

async function recordNameChanges(db: Database, saved: SummonerRow[], before: Map<string, StoredSummoner>) {
    const nameChanges = findNameChanges(saved, before)
    if (nameChanges.length > 0) await db.insert(summonerNameChangeLogs).values(nameChanges)
    return nameChanges.length
}

// Stamping both columns is what keeps a vanished puuid from pinning the head of
// either queue: updated_at alone would leave identity_checked_at NULL, and the
// identity query would hand the same dead rows back every batch.
async function markStale(db: Database, staleIds: string[]) {
    if (staleIds.length === 0) return
    await db.update(summoners).set({ updatedAt: new Date(), identityCheckedAt: new Date() }).where(inArray(summoners.id, staleIds))
}

export async function processSummonerRefresh(overrides: Partial<SummonerRefreshDeps> & Pick<SummonerRefreshDeps, 'dataRedis'>) {
    const deps = { ...defaultDeps, ...overrides }

    const plan = planBatch(await loadBatches(deps.db), Date.now())
    if (plan.batch.length === 0) {
        log.debug('No summoners found')
        return
    }

    const { saved, settled } = await saveRefreshed(await refreshAll(plan, deps), deps)
    const pass = summarisePass(settled)
    const nameChanges = await recordNameChanges(deps.db, saved, plan.byId)
    await markStale(deps.db, pass.staleIds)
    if (pass.settledKeys.length > 0) await deps.dataRedis.unlink(...pass.settledKeys)

    const errors = pass.failures
    // A batch every 10 seconds: debug, or it would outnumber every other worker line.
    log.debug(
        { updated: pass.rows.length, identityChecks: pass.identityChecks, nameChanges, errors },
        `Batch finished: ${pass.rows.length} updated, ${pass.identityChecks} identity checks, ${nameChanges} name changes, ${errors} errors`,
    )
}

export function createSummonerRefreshWorker(connection: ConnectionOptions, deps: Pick<SummonerRefreshDeps, 'dataRedis'>) {
    return new Worker(QUEUE_NAMES.summonerRefresh, () => processSummonerRefresh(deps), { connection, ...SWEEP_WORKER_OPTIONS })
}
