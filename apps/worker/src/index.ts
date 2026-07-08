import { setupSchedulers } from './queues/index.ts'
import { ensureIndexes } from '@prosbase/match-db'
import { runSeedIfNeeded } from './scripts/seed-check.ts'

import { leaderboardUpdateWorker } from './workers/leaderboard-update.ts'
import { matchCollectionWorker } from './workers/match-collection.ts'
import { matchProcessWorker } from './workers/match-process.ts'
import { ghostDiscoveryWorker } from './workers/ghost-discovery.ts'
import { nameChangeWorker } from './workers/name-change.ts'
import { summonerRefreshWorker } from './workers/summoner-refresh.ts'
import { seasonArchiveWorker } from './workers/season-archive.ts'
import { streamStatusWorker } from './workers/stream-status.ts'
import { startEsportsSyncLoop } from './workers/esports-sync.ts'
import { startStatsSyncLoop } from './workers/stats-sync.ts'

async function main() {
    console.log('Prosbase Worker v2.0.0 - Starting...')

    await ensureIndexes()
    await runSeedIfNeeded()
    await setupSchedulers()

    const workers = [
        leaderboardUpdateWorker,
        matchCollectionWorker,
        matchProcessWorker,
        ghostDiscoveryWorker,
        nameChangeWorker,
        summonerRefreshWorker,
        seasonArchiveWorker,
        streamStatusWorker,
    ]

    for (const worker of workers) {
        worker.on('failed', (job, err) => {
            console.error(`[${worker.name}] Job ${job?.id} failed`)
            console.error(err?.stack || err?.message || err)
            if ((err as any)?.cause) {
                console.error(`[${worker.name}] Cause:`, (err as any).cause)
            }
        })

        worker.on('completed', (job) => {
            console.log(`[${worker.name}] Job ${job.id} completed`)
        })

        worker.on('active', (job) => {
            console.log(`[${worker.name}] Job ${job.id} active`)
        })
    }

    startEsportsSyncLoop()
    startStatsSyncLoop()

    console.log(`Prosbase Worker v2.0.0 - ${workers.length} workers running`)

    process.on('SIGTERM', async () => {
        console.log('Shutting down workers...')
        await Promise.all(workers.map((w) => w.close()))
        process.exit(0)
    })
}

main().catch(console.error)
