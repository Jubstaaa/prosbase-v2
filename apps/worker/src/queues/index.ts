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

async function replaceImmediateJob(queue: Queue, name: string, jobId: string, delay = 0) {
    const existingJob = await queue.getJob(jobId)
    if (existingJob) {
        const state = await existingJob.getState()
        if (state !== 'active') {
            await existingJob.remove().catch(() => {})
        }
    }

    return queue.add(name, {}, {
        jobId,
        removeOnComplete: true,
        removeOnFail: 1000,
        delay,
    })
}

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

    await replaceImmediateJob(esportsSyncQueue, 'esports-sync-immediate', 'esports-sync-immediate', 5000)
    await replaceImmediateJob(leaderboardQueue, 'leaderboard-update-immediate', 'leaderboard-update-immediate')
    await replaceImmediateJob(summonerRefreshQueue, 'summoner-refresh-immediate', 'summoner-refresh-immediate')

    console.log('[Scheduler] All job schedules registered and immediate jobs triggered')
}
