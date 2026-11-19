import { Queue } from 'bullmq'
import { createLogger } from '../logger.ts'
import { redis } from '../redis.ts'

const log = createLogger('scheduler')

const connection = redis

const defaultJobOptions = {
    removeOnComplete: { age: 3600, count: 50 },
    removeOnFail: { age: 24 * 3600, count: 100 },
}

const leaderboardQueue = new Queue('leaderboard-update', { connection, defaultJobOptions })
const matchCollectionQueue = new Queue('match-collection', { connection, defaultJobOptions })
export const matchProcessQueue = new Queue('match-process', { connection, defaultJobOptions })
const ghostDiscoveryQueue = new Queue('ghost-discovery', { connection, defaultJobOptions })
const summonerRefreshQueue = new Queue('summoner-refresh', { connection, defaultJobOptions })
const streamStatusQueue = new Queue('stream-status', { connection, defaultJobOptions })
const seasonArchiveQueue = new Queue('season-archive', { connection, defaultJobOptions })

export async function setupSchedulers() {
    await leaderboardQueue.upsertJobScheduler('leaderboard-cron', { every: 5 * 60 * 1000 }, { name: 'leaderboard-update' })
    await matchCollectionQueue.upsertJobScheduler('match-collection-cron', { every: 5 * 60 * 1000 }, { name: 'match-collection' })
    await ghostDiscoveryQueue.upsertJobScheduler('ghost-discovery-cron', { every: 10 * 60 * 1000 }, { name: 'ghost-discovery' })
    await summonerRefreshQueue.upsertJobScheduler('summoner-refresh-cron', { every: 10 * 1000 }, { name: 'summoner-refresh' })
    await streamStatusQueue.upsertJobScheduler('stream-status-cron', { every: 2 * 60 * 1000 }, { name: 'stream-status' })
    await seasonArchiveQueue.upsertJobScheduler('season-archive-cron', { every: 6 * 60 * 60 * 1000 }, { name: 'season-archive' })

    log.info('Triggering immediate jobs')

    await leaderboardQueue.add(
        'leaderboard-update-immediate',
        {},
        {
            jobId: 'leaderboard-update-immediate',
            removeOnComplete: true,
            removeOnFail: 1000,
        },
    )

    await summonerRefreshQueue.add(
        'summoner-refresh-immediate',
        {},
        {
            jobId: 'summoner-refresh-immediate',
            removeOnComplete: true,
            removeOnFail: 1000,
        },
    )

    log.info('All job schedules registered and immediate jobs triggered')
}
