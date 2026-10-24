import { setupSchedulers } from './queues/index.ts'
import { ensureIndexes } from '@prosbase/match-db'
import { runSeedIfNeeded } from './scripts/seed-check.ts'

import { leaderboardUpdateWorker } from './workers/leaderboard-update.ts'
import { matchCollectionWorker } from './workers/match-collection.ts'
import { ghostDiscoveryWorker } from './workers/ghost-discovery.ts'
import { summonerRefreshWorker } from './workers/summoner-refresh.ts'
import { seasonArchiveWorker } from './workers/season-archive.ts'
import { streamStatusWorker } from './workers/stream-status.ts'
import { startEsportsSyncLoop } from './workers/esports-sync.ts'
import { startStatsSyncLoop } from './workers/stats-sync.ts'
import { superviseWorkers } from './worker-events.ts'

async function main() {
    console.log('Prosbase Worker v2.0.0 - Starting...')

    await ensureIndexes()
    await runSeedIfNeeded()
    await setupSchedulers()

    const workers = [
        leaderboardUpdateWorker,
        matchCollectionWorker,
        ghostDiscoveryWorker,
        summonerRefreshWorker,
        seasonArchiveWorker,
        streamStatusWorker,
    ]

    superviseWorkers(workers)

    startEsportsSyncLoop()
    startStatsSyncLoop()

    console.log(`Prosbase Worker v2.0.0 - ${workers.length} workers running`)
}

main().catch(console.error)
