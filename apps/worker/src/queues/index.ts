import { Queue } from 'bullmq'
import { redis } from '../redis.ts'

const connection = redis

export const leaderboardQueue = new Queue('leaderboard-update', { connection })
export const matchCollectionQueue = new Queue('match-collection', { connection })
export const matchInfoQueue = new Queue('match-info', { connection })
export const matchTimelineQueue = new Queue('match-timeline', { connection })
export const ghostDiscoveryQueue = new Queue('ghost-discovery', { connection })
export const nameChangeQueue = new Queue('name-change', { connection })
export const streamStatusQueue = new Queue('stream-status', { connection })
export const gameDataSyncQueue = new Queue('game-data-sync', { connection })
export const seasonArchiveQueue = new Queue('season-archive', { connection })
export const esportsSyncQueue = new Queue('esports-sync', { connection })

export async function setupSchedulers() {
    await leaderboardQueue.upsertJobScheduler('leaderboard-cron', {
        every: 10 * 60 * 1000,
    }, { name: 'leaderboard-update' })

    await matchCollectionQueue.upsertJobScheduler('match-collection-cron', {
        every: 10 * 60 * 1000,
    }, { name: 'match-collection' })

    await matchInfoQueue.upsertJobScheduler('match-info-cron', {
        every: 10 * 60 * 1000,
    }, { name: 'match-info' })

    await matchTimelineQueue.upsertJobScheduler('match-timeline-cron', {
        every: 10 * 60 * 1000,
    }, { name: 'match-timeline' })

    await ghostDiscoveryQueue.upsertJobScheduler('ghost-discovery-cron', {
        every: 10 * 60 * 1000,
    }, { name: 'ghost-discovery' })

    await nameChangeQueue.upsertJobScheduler('name-change-cron', {
        every: 30 * 60 * 1000,
    }, { name: 'name-change' })

    await streamStatusQueue.upsertJobScheduler('stream-status-cron', {
        every: 2 * 60 * 1000,
    }, { name: 'stream-status' })

    await gameDataSyncQueue.upsertJobScheduler('game-data-sync-cron', {
        every: 24 * 60 * 60 * 1000,
    }, { name: 'game-data-sync' })

    await seasonArchiveQueue.upsertJobScheduler('season-archive-cron', {
        every: 6 * 60 * 60 * 1000,
    }, { name: 'season-archive' })

    await esportsSyncQueue.upsertJobScheduler('esports-sync-cron', {
        every: 24 * 60 * 60 * 1000,
    }, { name: 'esports-sync' })

    console.log('[Scheduler] All job schedules registered')
}
