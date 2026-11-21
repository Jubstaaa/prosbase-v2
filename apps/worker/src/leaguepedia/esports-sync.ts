import type { Redis } from 'ioredis'
import { createLogger } from '../runtime/logger.ts'
import { startGuardedLoop } from '../runtime/loop.ts'
import { runLeagueSync } from './esports-sync/leagues.ts'
import { runPlayerSync } from './esports-sync/players.ts'
import { runTeamLeagueSync } from './esports-sync/team-leagues.ts'
import { runTeamSync } from './esports-sync/teams.ts'

export { insertChunked } from './esports-sync/insert-chunked.ts'
export { buildPlayerHandleCounts, buildPlayerPhotoMap, resolvePlayerPhoto } from './esports-sync/player-photos.ts'
export { assignPlayerSlugs } from './esports-sync/player-slugs.ts'
export { buildTeamIdLookup } from './esports-sync/team-lookup.ts'
export { buildSocialLink, decodeHtmlEntities, wikiImageUrl } from './esports-sync/wiki-text.ts'
export { selectWomenLeaguePlayerIds } from './esports-sync/women-league.ts'

const log = createLogger('esports-sync')

export interface EsportsSyncStep {
    name: string
    // Steps whose rows this one reads. When one of them failed or was skipped in the same run,
    // this one is skipped: run against a half-written table, the players upsert would reset
    // every player's team to null.
    dependsOn?: string[]
    run: () => Promise<unknown>
}

// Team-leagues and players resolve wiki team names to stored teams (team-leagues also to
// stored leagues). On an empty database the teams sync takes minutes.
export const SYNC_STEPS: EsportsSyncStep[] = [
    { name: 'leagues', run: runLeagueSync },
    { name: 'teams', run: runTeamSync },
    { name: 'team-leagues', dependsOn: ['leagues', 'teams'], run: runTeamLeagueSync },
    { name: 'players', dependsOn: ['teams'], run: runPlayerSync },
]

// When each step last succeeded, so an outage that outlasts the daily run is noticed.
export interface SyncHealthStore {
    lastSuccess(): Promise<Record<string, number>>
    recordSuccess(step: string, at: number): Promise<void>
    // Marks steps not seen before at `at` and returns when each was first tried, so a step that
    // has never succeeded still ages.
    firstSeen(steps: string[], at: number): Promise<Record<string, number>>
}

const HEALTH_KEY = 'esports-sync:last-success'
const FIRST_SEEN_KEY = 'esports-sync:first-seen'

function timestamps(stored: Record<string, string>) {
    return Object.fromEntries(Object.entries(stored).map(([step, at]) => [step, Number(at)]))
}

export function redisSyncHealthStore(redis: Pick<Redis, 'hgetall' | 'hset' | 'hsetnx'>): SyncHealthStore {
    return {
        async lastSuccess() {
            return timestamps(await redis.hgetall(HEALTH_KEY))
        },
        async recordSuccess(step, at) {
            await redis.hset(HEALTH_KEY, step, String(at))
        },
        async firstSeen(steps, at) {
            await Promise.all(steps.map((step) => redis.hsetnx(FIRST_SEEN_KEY, step, String(at))))
            return timestamps(await redis.hgetall(FIRST_SEEN_KEY))
        },
    }
}

// Two daily runs missed: one failed run is a transient wiki outage, two are worth a look.
const STALE_AFTER_MS = 2 * 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

async function warnAboutStaleSteps(steps: EsportsSyncStep[], health: SyncHealthStore, now: number) {
    let lastSuccess: Record<string, number>
    let firstSeen: Record<string, number>
    try {
        lastSuccess = await health.lastSuccess()
        firstSeen = await health.firstSeen(
            steps.map((step) => step.name),
            now,
        )
    } catch (error) {
        log.warn({ err: error }, 'Could not read when the sync steps last succeeded')
        return
    }
    for (const { name } of steps) {
        const succeededAt = lastSuccess[name]
        if (succeededAt !== undefined) {
            if (now - succeededAt > STALE_AFTER_MS) {
                log.warn(
                    { step: name, lastSuccess: new Date(succeededAt).toISOString() },
                    `${name} last succeeded ${Math.round((now - succeededAt) / HOUR_MS)} h ago`,
                )
            }
            continue
        }
        const triedSince = firstSeen[name]
        if (triedSince !== undefined && now - triedSince > STALE_AFTER_MS) {
            log.warn(
                { step: name, firstSeen: new Date(triedSince).toISOString() },
                `${name} has not succeeded since it was first run ${Math.round((now - triedSince) / HOUR_MS)} h ago`,
            )
        }
    }
}

async function recordSuccess(health: SyncHealthStore, step: string, at: number) {
    try {
        await health.recordSuccess(step, at)
    } catch (error) {
        log.warn({ err: error, step }, `Could not record that ${step} succeeded`)
    }
}

interface RunOptions {
    steps?: EsportsSyncStep[]
    // Checked between steps; the step in progress always finishes.
    signal?: AbortSignal
    health?: SyncHealthStore
    now?: () => number
}

// A failed step does not stop the independent ones, which still refresh their own rows.
export async function runEsportsSync({ steps = SYNC_STEPS, signal, health, now = Date.now }: RunOptions = {}) {
    if (health) await warnAboutStaleSteps(steps, health, now())

    const errors: Error[] = []
    const failed: string[] = []
    const skipped: string[] = []
    for (const step of steps) {
        if (signal?.aborted) {
            log.info(`Stopping before ${step.name}`)
            break
        }
        if (step.dependsOn?.some((name) => failed.includes(name) || skipped.includes(name))) {
            skipped.push(step.name)
            continue
        }
        try {
            await step.run()
        } catch (error) {
            failed.push(step.name)
            errors.push(new Error(`${step.name} sync failed`, { cause: error }))
            log.error({ err: error, step: step.name }, `${step.name} sync failed`)
            continue
        }
        if (health) await recordSuccess(health, step.name, now())
    }

    if (failed.length > 0) {
        const skippedPart = skipped.length > 0 ? `; skipped: ${skipped.join(', ')}` : ''
        throw new AggregateError(errors, `Esports sync steps failed: ${failed.join(', ')}${skippedPart}`)
    }
}

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000
const STARTUP_DELAY_MS = 5_000

export function startEsportsSyncLoop({ steps = SYNC_STEPS, health }: Pick<RunOptions, 'steps' | 'health'> = {}) {
    const controller = new AbortController()
    const loop = startGuardedLoop({
        name: 'esports-sync',
        intervalMs: SYNC_INTERVAL_MS,
        startupDelayMs: STARTUP_DELAY_MS,
        run: () => runEsportsSync({ steps, health, signal: controller.signal }),
    })
    return {
        // The whole sequence takes minutes and the worker gets 30 s to stop: the abort keeps
        // further steps from starting, and the shutdown timeout ends the current one (its writes
        // are idempotent upserts the next run repeats).
        async stop() {
            controller.abort()
            await loop.stop()
        },
    }
}
