import { Queue, type JobsOptions, type WorkerOptions } from 'bullmq'
import type Redis from 'ioredis'
import { createLogger } from './runtime/logger.ts'

const log = createLogger('scheduler')

export const QUEUE_NAMES = {
    leaderboard: 'leaderboard-update',
    matchCollection: 'match-collection',
    matchProcess: 'match-process',
    ghostDiscovery: 'ghost-discovery',
    summonerRefresh: 'summoner-refresh',
    streamStatus: 'stream-status',
    seasonArchive: 'season-archive',
} as const

// The Riot sweeps run for minutes, paced by the quota rather than the CPU. One job at a time
// keeps two sweeps from spending the same bucket, and the long lock keeps BullMQ from
// declaring a slow but healthy sweep stalled and starting a second copy of it.
export const SWEEP_WORKER_OPTIONS = {
    concurrency: 1,
    lockDuration: 600_000,
    lockRenewTime: 300_000,
} satisfies Omit<WorkerOptions, 'connection'>

const defaultJobOptions = {
    removeOnComplete: { age: 3600, count: 50 },
    removeOnFail: { age: 24 * 3600, count: 100 },
}

// The fixed jobId keeps a restart from stacking a second run on one that is still waiting.
// BullMQ ignores an add whose id is still stored, failed jobs included, so a failed startup
// run must be removed or every later restart would silently skip it.
const STARTUP_JOB_OPTIONS = { removeOnComplete: true, removeOnFail: true } satisfies JobsOptions

export function createQueues(connection: Redis) {
    const queue = (name: string) => new Queue(name, { connection, defaultJobOptions })
    return {
        leaderboard: queue(QUEUE_NAMES.leaderboard),
        matchCollection: queue(QUEUE_NAMES.matchCollection),
        matchProcess: queue(QUEUE_NAMES.matchProcess),
        ghostDiscovery: queue(QUEUE_NAMES.ghostDiscovery),
        summonerRefresh: queue(QUEUE_NAMES.summonerRefresh),
        streamStatus: queue(QUEUE_NAMES.streamStatus),
        seasonArchive: queue(QUEUE_NAMES.seasonArchive),
    }
}

type SchedulerQueue = Pick<Queue, 'add' | 'upsertJobScheduler'>
type SchedulerQueues = Record<Exclude<keyof ReturnType<typeof createQueues>, 'matchProcess'>, SchedulerQueue>

export async function setupSchedulers(queues: SchedulerQueues) {
    await queues.leaderboard.upsertJobScheduler('leaderboard-cron', { every: 5 * 60 * 1000 }, { name: QUEUE_NAMES.leaderboard })
    await queues.matchCollection.upsertJobScheduler(
        'match-collection-cron',
        { every: 5 * 60 * 1000 },
        { name: QUEUE_NAMES.matchCollection },
    )
    await queues.ghostDiscovery.upsertJobScheduler('ghost-discovery-cron', { every: 10 * 60 * 1000 }, { name: QUEUE_NAMES.ghostDiscovery })
    await queues.summonerRefresh.upsertJobScheduler('summoner-refresh-cron', { every: 10 * 1000 }, { name: QUEUE_NAMES.summonerRefresh })
    await queues.streamStatus.upsertJobScheduler('stream-status-cron', { every: 2 * 60 * 1000 }, { name: QUEUE_NAMES.streamStatus })
    await queues.seasonArchive.upsertJobScheduler('season-archive-cron', { every: 6 * 60 * 60 * 1000 }, { name: QUEUE_NAMES.seasonArchive })

    log.info('Triggering immediate jobs')

    await queues.leaderboard.add('leaderboard-update-immediate', {}, { jobId: 'leaderboard-update-immediate', ...STARTUP_JOB_OPTIONS })
    await queues.summonerRefresh.add('summoner-refresh-immediate', {}, { jobId: 'summoner-refresh-immediate', ...STARTUP_JOB_OPTIONS })

    log.info('All job schedules registered and immediate jobs triggered')
}
