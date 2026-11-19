import { createQueues, setupSchedulers } from './queues/index.ts'

import { createLeaderboardUpdateWorker } from './workers/leaderboard-update.ts'
import { createMatchCollectionWorker } from './workers/match-collection.ts'
import { createGhostDiscoveryWorker } from './workers/ghost-discovery.ts'
import { createSummonerRefreshWorker } from './workers/summoner-refresh.ts'
import { createSeasonArchiveWorker } from './workers/season-archive.ts'
import { createStreamStatusWorker } from './workers/stream-status.ts'
import { startEsportsSyncLoop } from './workers/esports-sync.ts'
import { startStatsSyncLoop } from './workers/stats-sync.ts'
import { cacheRedis, dataRedis } from './data-redis.ts'
import { mainWorkerEnvSchema, parseWorkerEnv } from './env.ts'
import { redis } from './redis.ts'
import { snapshotHeapOnSignal } from './heap-snapshot.ts'
import { startHeartbeat } from './heartbeat.ts'
import { shutdownOnSignal } from './shutdown.ts'
import { superviseWorkers } from './worker-events.ts'
import { createLogger } from './logger.ts'

const log = createLogger('main')

async function main() {
    parseWorkerEnv(mainWorkerEnvSchema, process.env)
    log.info('Prosbase Worker v2.0.0 - Starting')
    snapshotHeapOnSignal('worker')

    const queues = createQueues(redis)
    await setupSchedulers(queues)

    const workers = [
        createLeaderboardUpdateWorker(redis, cacheRedis),
        createMatchCollectionWorker(redis, { matchProcessQueue: queues.matchProcess }),
        createGhostDiscoveryWorker(redis),
        createSummonerRefreshWorker(redis, { dataRedis }),
        createSeasonArchiveWorker(redis),
        createStreamStatusWorker(redis, dataRedis),
    ]

    superviseWorkers(workers)
    startHeartbeat({ redis, isRunning: () => workers.every((worker) => worker.isRunning()) })

    const loops = [startEsportsSyncLoop(), startStatsSyncLoop()]

    shutdownOnSignal([
        () => Promise.all([...workers.map((worker) => worker.close()), ...loops.map((loop) => loop.stop())]),
        () => Promise.all(Object.values(queues).map((queue) => queue.close())),
        () => Promise.all([redis.quit(), dataRedis.quit(), cacheRedis.quit()]),
    ])

    log.info({ workers: workers.length }, `Prosbase Worker v2.0.0 - ${workers.length} workers running`)
}

main().catch((error) => {
    log.fatal({ err: error }, 'Prosbase Worker failed to start')
    process.exit(1)
})
