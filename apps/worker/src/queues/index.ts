import { Queue } from 'bullmq'
import { redis } from '../redis.ts'

const connection = redis

export const leaderboardQueue = new Queue('leaderboard-update', { connection })
export const matchCollectionQueue = new Queue('match-collection', { connection })
export const matchProcessQueue = new Queue('match-process', { connection })
export const ghostDiscoveryQueue = new Queue('ghost-discovery', { connection })
export const nameChangeQueue = new Queue('name-change', { connection })
export const summonerRefreshQueue = new Queue('summoner-refresh', { connection })
export const streamStatusQueue = new Queue('stream-status', { connection })
export const seasonArchiveQueue = new Queue('season-archive', { connection })
export const esportsSyncQueue = new Queue('esports-sync', { connection })

export async function setupSchedulers() {
    await leaderboardQueue.upsertJobScheduler('leaderboard-cron', { every: 5 * 60 * 1000 }, { name: 'leaderboard-update' })
    await matchCollectionQueue.upsertJobScheduler('match-collection-cron', { every: 10 * 60 * 1000 }, { name: 'match-collection' })
    await ghostDiscoveryQueue.upsertJobScheduler('ghost-discovery-cron', { every: 10 * 60 * 1000 }, { name: 'ghost-discovery' })
    await nameChangeQueue.upsertJobScheduler('name-change-cron', { every: 30 * 60 * 1000 }, { name: 'name-change' })
    await summonerRefreshQueue.upsertJobScheduler('summoner-refresh-cron', { every: 10 * 1000 }, { name: 'summoner-refresh' })
    await streamStatusQueue.upsertJobScheduler('stream-status-cron', { every: 2 * 60 * 1000 }, { name: 'stream-status' })
    await seasonArchiveQueue.upsertJobScheduler('season-archive-cron', { every: 6 * 60 * 60 * 1000 }, { name: 'season-archive' })
    await esportsSyncQueue.upsertJobScheduler('esports-sync-cron', { every: 24 * 60 * 60 * 1000 }, { name: 'esports-sync' })

    console.log('[Scheduler] Triggering immediate jobs...')

    await esportsSyncQueue.add('esports-sync-immediate', {}, {
        jobId: 'esports-sync-immediate',
        removeOnComplete: true,
        removeOnFail: 1000,
        delay: 5000,
    })

    await leaderboardQueue.add('leaderboard-update-immediate', {}, {
        jobId: 'leaderboard-update-immediate',
        removeOnComplete: true,
        removeOnFail: 1000,
    })

    await summonerRefreshQueue.add('summoner-refresh-immediate', {}, {
        jobId: 'summoner-refresh-immediate',
        removeOnComplete: true,
        removeOnFail: 1000,
    })

    console.log('[Scheduler] All job schedules registered and immediate jobs triggered')
}
