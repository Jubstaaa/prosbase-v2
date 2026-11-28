import type { Redis } from 'ioredis'

import { createLogger } from '../runtime/logger.ts'
import { startGuardedLoop } from '../runtime/loop.ts'
import { runLeagueSync } from './esports-sync/leagues.ts'
import { runPlayerSync } from './esports-sync/players.ts'
import { runTeamLeagueSync } from './esports-sync/team-leagues.ts'
import { runTeamSync } from './esports-sync/teams.ts'

export {
    buildPlayerHandleCounts,
    buildPlayerPhotoMap,
    resolvePlayerPhoto,
} from './esports-sync/player-photos.ts'
export { assignPlayerSlugs } from './esports-sync/player-slugs.ts'
export { buildTeamIdLookup } from './esports-sync/team-lookup.ts'
export {
    buildSocialLink,
    decodeHtmlEntities,
    wikiImageUrl,
} from './esports-sync/wiki-text.ts'
export { selectWomenLeaguePlayerIds } from './esports-sync/women-league.ts'

const log = createLogger('esports-sync')

export interface EsportsSyncStep {
    dependsOn?: string[] | undefined
    name: string
    run: () => Promise<unknown>
}

export const SYNC_STEPS: EsportsSyncStep[] = [
    { name: 'leagues', run: runLeagueSync },
    { name: 'teams', run: runTeamSync },
    {
        dependsOn: ['leagues', 'teams'],
        name: 'team-leagues',
        run: runTeamLeagueSync,
    },
    { dependsOn: ['teams'], name: 'players', run: runPlayerSync },
]

export interface SyncHealthStore {
    firstSeen(steps: string[], at: number): Promise<Record<string, number>>
    lastSuccess(): Promise<Record<string, number>>
    recordSuccess(step: string, at: number): Promise<void>
}

const HEALTH_KEY = 'esports-sync:last-success'
const FIRST_SEEN_KEY = 'esports-sync:first-seen'

export function redisSyncHealthStore(
    redis: Pick<Redis, 'hgetall' | 'hset' | 'hsetnx'>
): SyncHealthStore {
    return {
        async firstSeen(steps, at) {
            await Promise.all(
                steps.map(step =>
                    redis.hsetnx(FIRST_SEEN_KEY, step, String(at))
                )
            )
            return timestamps(await redis.hgetall(FIRST_SEEN_KEY))
        },
        async lastSuccess() {
            return timestamps(await redis.hgetall(HEALTH_KEY))
        },
        async recordSuccess(step, at) {
            await redis.hset(HEALTH_KEY, step, String(at))
        },
    }
}

function timestamps(stored: Record<string, string>) {
    return Object.fromEntries(
        Object.entries(stored).map(([step, at]) => [step, Number(at)])
    )
}

const STALE_AFTER_MS = 2 * 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

interface RunOptions {
    health?: SyncHealthStore | undefined
    now?: () => number

    signal?: AbortSignal
    steps?: EsportsSyncStep[]
}

export async function runEsportsSync({
    health,
    now = Date.now,
    signal,
    steps = SYNC_STEPS,
}: RunOptions = {}) {
    if (health) await warnAboutStaleSteps(steps, health, now())

    const errors: Error[] = []
    const failed: string[] = []
    const skipped: string[] = []
    for (const step of steps) {
        if (signal?.aborted) {
            log.info(`Stopping before ${step.name}`)
            break
        }
        if (
            step.dependsOn?.some(
                name => failed.includes(name) || skipped.includes(name)
            )
        ) {
            skipped.push(step.name)
            continue
        }
        try {
            await step.run()
        } catch (error) {
            failed.push(step.name)
            errors.push(new Error(`${step.name} sync failed`, { cause: error }))
            log.error(
                { err: error, step: step.name },
                `${step.name} sync failed`
            )
            continue
        }
        if (health) await recordSuccess(health, step.name, now())
    }

    if (failed.length > 0) {
        const skippedPart =
            skipped.length > 0 ? `; skipped: ${skipped.join(', ')}` : ''
        throw new AggregateError(
            errors,
            `Esports sync steps failed: ${failed.join(', ')}${skippedPart}`
        )
    }
}

async function recordSuccess(
    health: SyncHealthStore,
    step: string,
    at: number
) {
    try {
        await health.recordSuccess(step, at)
    } catch (error) {
        log.warn(
            { err: error, step },
            `Could not record that ${step} succeeded`
        )
    }
}

async function warnAboutStaleSteps(
    steps: EsportsSyncStep[],
    health: SyncHealthStore,
    now: number
) {
    let lastSuccess: Record<string, number>
    let firstSeen: Record<string, number>
    try {
        lastSuccess = await health.lastSuccess()
        firstSeen = await health.firstSeen(
            steps.map(step => step.name),
            now
        )
    } catch (error) {
        log.warn(
            { err: error },
            'Could not read when the sync steps last succeeded'
        )
        return
    }
    for (const { name } of steps) {
        const succeededAt = lastSuccess[name]
        if (succeededAt !== undefined) {
            if (now - succeededAt > STALE_AFTER_MS) {
                log.warn(
                    {
                        lastSuccess: new Date(succeededAt).toISOString(),
                        step: name,
                    },
                    `${name} last succeeded ${Math.round((now - succeededAt) / HOUR_MS)} h ago`
                )
            }
            continue
        }
        const triedSince = firstSeen[name]
        if (triedSince !== undefined && now - triedSince > STALE_AFTER_MS) {
            log.warn(
                { firstSeen: new Date(triedSince).toISOString(), step: name },
                `${name} has not succeeded since it was first run ${Math.round((now - triedSince) / HOUR_MS)} h ago`
            )
        }
    }
}

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000
const STARTUP_DELAY_MS = 5_000

export function startEsportsSyncLoop({
    health,
    steps = SYNC_STEPS,
}: Pick<RunOptions, 'health' | 'steps'> = {}) {
    const controller = new AbortController()
    const loop = startGuardedLoop({
        intervalMs: SYNC_INTERVAL_MS,
        name: 'esports-sync',
        run: () => runEsportsSync({ health, signal: controller.signal, steps }),
        startupDelayMs: STARTUP_DELAY_MS,
    })
    return {
        async stop() {
            controller.abort()
            await loop.stop()
        },
    }
}
