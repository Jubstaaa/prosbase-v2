import { Queue, type JobsOptions } from 'bullmq'
import type Redis from 'ioredis'
import { createLogger } from './runtime/logger.ts'

const log = createLogger('scheduler')

const defaultJobOptions = {
    removeOnComplete: { age: 3600, count: 50 },
    removeOnFail: { age: 24 * 3600, count: 100 },
}

// The fixed jobId keeps a restart from stacking a second run on one that is still waiting.
// BullMQ ignores an add whose id is still stored, failed jobs included, so a failed startup
// run must be removed or every later restart would silently skip it.
export const STARTUP_JOB_OPTIONS = { removeOnComplete: true, removeOnFail: true } satisfies JobsOptions

export function createQueues(connection: Redis) {
    const queue = (name: string) => new Queue(name, { connection, defaultJobOptions })
    return {
        leaderboard: queue('leaderboard-update'),
        matchCollection: queue('match-collection'),
        matchProcess: queue('match-process'),
        ghostDiscovery: queue('ghost-discovery'),
        summonerRefresh: queue('summoner-refresh'),
        streamStatus: queue('stream-status'),
        seasonArchive: queue('season-archive'),
    }
}

type SchedulerQueue = Pick<Queue, 'add' | 'upsertJobScheduler'>
type SchedulerQueues = Record<Exclude<keyof ReturnType<typeof createQueues>, 'matchProcess'>, SchedulerQueue>

export async function setupSchedulers(queues: SchedulerQueues) {
    await queues.leaderboard.upsertJobScheduler('leaderboard-cron', { every: 5 * 60 * 1000 }, { name: 'leaderboard-update' })
    await queues.matchCollection.upsertJobScheduler('match-collection-cron', { every: 5 * 60 * 1000 }, { name: 'match-collection' })
    await queues.ghostDiscovery.upsertJobScheduler('ghost-discovery-cron', { every: 10 * 60 * 1000 }, { name: 'ghost-discovery' })
    await queues.summonerRefresh.upsertJobScheduler('summoner-refresh-cron', { every: 10 * 1000 }, { name: 'summoner-refresh' })
    await queues.streamStatus.upsertJobScheduler('stream-status-cron', { every: 2 * 60 * 1000 }, { name: 'stream-status' })
    await queues.seasonArchive.upsertJobScheduler('season-archive-cron', { every: 6 * 60 * 60 * 1000 }, { name: 'season-archive' })

    log.info('Triggering immediate jobs')

    await queues.leaderboard.add('leaderboard-update-immediate', {}, { jobId: 'leaderboard-update-immediate', ...STARTUP_JOB_OPTIONS })
    await queues.summonerRefresh.add('summoner-refresh-immediate', {}, { jobId: 'summoner-refresh-immediate', ...STARTUP_JOB_OPTIONS })

    log.info('All job schedules registered and immediate jobs triggered')
}
