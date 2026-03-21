import { setupSchedulers } from './queues/index.ts'
import { ensureIndexes } from '@prosbase/match-db'
import { runSeedIfNeeded } from './scripts/seed-check.ts'

import { leaderboardUpdateWorker } from './workers/leaderboard-update.ts'
import { matchCollectionWorker } from './workers/match-collection.ts'
import { matchInfoWorker } from './workers/match-info.ts'
import { matchTimelineWorker } from './workers/match-timeline.ts'
import { ghostDiscoveryWorker } from './workers/ghost-discovery.ts'
import { nameChangeWorker } from './workers/name-change.ts'
import { seasonArchiveWorker } from './workers/season-archive.ts'
import { gameDataSyncWorker } from './workers/game-data-sync.ts'
import { streamStatusWorker } from './workers/stream-status.ts'
import { esportsSyncWorker } from './workers/esports-sync.ts'

async function main() {
    console.log('Prosbase Worker v2.0.0 - Starting...')

    await ensureIndexes()
    console.log('[MongoDB] Indexes ensured')

    await runSeedIfNeeded()
    console.log('[Seed] Reference data ensured')

    await setupSchedulers()

    const workers = [
        leaderboardUpdateWorker,
        matchCollectionWorker,
        matchInfoWorker,
        matchTimelineWorker,
        ghostDiscoveryWorker,
        nameChangeWorker,
        seasonArchiveWorker,
        gameDataSyncWorker,
        streamStatusWorker,
        esportsSyncWorker,
    ]

    for (const worker of workers) {
        worker.on('failed', (job, err) => {
            console.error(`[${worker.name}] Job ${job?.id} failed:`, err.message)
        })

        worker.on('completed', (job) => {
            console.log(`[${worker.name}] Job ${job.id} completed`)
        })
    }

    console.log(`Prosbase Worker v2.0.0 - ${workers.length} workers running`)

    process.on('SIGTERM', async () => {
        console.log('Shutting down workers...')
        await Promise.all(workers.map((w) => w.close()))
        process.exit(0)
    })
}

main().catch(console.error)
