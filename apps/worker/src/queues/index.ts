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
export const seasonArchiveQueue = new Queue('season-archive', { connection })
export const esportsSyncQueue = new Queue('esports-sync', { connection })

export async function setupSchedulers() {
    // ━━━ REGISTER RECURRING CRON JOBS ━━━
    await leaderboardQueue.upsertJobScheduler('leaderboard-cron', { every: 5 * 60 * 1000 }, { name: 'leaderboard-update' })
    await matchCollectionQueue.upsertJobScheduler('match-collection-cron', { every: 10 * 60 * 1000 }, { name: 'match-collection' })
    await matchInfoQueue.upsertJobScheduler('match-info-cron', { every: 10 * 60 * 1000 }, { name: 'match-info' })
    await matchTimelineQueue.upsertJobScheduler('match-timeline-cron', { every: 10 * 60 * 1000 }, { name: 'match-timeline' })
    await ghostDiscoveryQueue.upsertJobScheduler('ghost-discovery-cron', { every: 10 * 60 * 1000 }, { name: 'ghost-discovery' })
    await nameChangeQueue.upsertJobScheduler('name-change-cron', { every: 30 * 60 * 1000 }, { name: 'name-change' })
    await streamStatusQueue.upsertJobScheduler('stream-status-cron', { every: 2 * 60 * 1000 }, { name: 'stream-status' })
    await seasonArchiveQueue.upsertJobScheduler('season-archive-cron', { every: 6 * 60 * 60 * 1000 }, { name: 'season-archive' })
    await esportsSyncQueue.upsertJobScheduler('esports-sync-cron', { every: 24 * 60 * 60 * 1000 }, { name: 'esports-sync' })

    // ━━━ TRIGGER IMMEDIATE JOBS FOR DEVELOPMENT ━━━
    console.log('[Scheduler] Triggering immediate jobs...')
    
    // Start syncing esports data right away
    await esportsSyncQueue.add('esports-sync-immediate', {}, {
        removeOnComplete: true,
        removeOnFail: 1000
    })

    // Update leaderboard immediately
    await leaderboardQueue.add('leaderboard-update-immediate', {}, {
        removeOnComplete: true,
        removeOnFail: 1000
    })

    console.log('[Scheduler] All job schedules registered and immediate jobs triggered')
}
