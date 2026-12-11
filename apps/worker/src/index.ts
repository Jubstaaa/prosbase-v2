import {
    flushErrorReports,
    initErrorReporting,
} from '@prosbase/shared/error-reporting'

import {
    redisSyncHealthStore,
    startEsportsSyncLoop,
} from './leaguepedia/esports-sync.ts'
import { startStatsSyncLoop } from './leaguepedia/stats-sync.ts'
import { createQueues, setupSchedulers } from './queues.ts'
import { cacheRedis, dataRedis } from './runtime/data-redis.ts'
import { mainWorkerEnvSchema, parseWorkerEnv } from './runtime/env.ts'
import { snapshotHeapOnSignal } from './runtime/heap-snapshot.ts'
import { startHeartbeat } from './runtime/heartbeat.ts'
import { createLogger } from './runtime/logger.ts'
import { redis } from './runtime/redis.ts'
import { shutdownOnSignal } from './runtime/shutdown.ts'
import { superviseWorkers } from './runtime/worker-events.ts'
import { createGhostDiscoveryWorker } from './workers/ghost-discovery.ts'
import { createLeaderboardUpdateWorker } from './workers/leaderboard-update.ts'
import { createMatchCollectionWorker } from './workers/match-collection.ts'
import { createSeasonArchiveWorker } from './workers/season-archive.ts'
import { createStreamStatusWorker } from './workers/stream-status.ts'
import { createSummonerRefreshWorker } from './workers/summoner-refresh.ts'

const log = createLogger('main')

async function main() {
    const env = parseWorkerEnv(mainWorkerEnvSchema, process.env)
    initErrorReporting('worker', env.GLITCHTIP_DSN)
    log.info('Prosbase Worker v2.0.0 - Starting')
    snapshotHeapOnSignal('worker')

    const queues = createQueues(redis)
    await setupSchedulers(queues)

    const workers = [
        createLeaderboardUpdateWorker(redis, cacheRedis),
        createMatchCollectionWorker(redis, {
            matchProcessQueue: queues.matchProcess,
        }),
        createGhostDiscoveryWorker(redis),
        createSummonerRefreshWorker(redis, { dataRedis }),
        createSeasonArchiveWorker(redis),
        createStreamStatusWorker(redis, dataRedis),
    ]

    superviseWorkers(workers)
    startHeartbeat({ redis, workers })

    const loops = [
        startEsportsSyncLoop({ health: redisSyncHealthStore(dataRedis) }),
        startStatsSyncLoop(),
    ]

    shutdownOnSignal([
        () =>
            Promise.all([
                ...workers.map(worker => worker.close()),
                ...loops.map(loop => loop.stop()),
            ]),
        () => Promise.all(Object.values(queues).map(queue => queue.close())),
        () => Promise.all([redis.quit(), dataRedis.quit(), cacheRedis.quit()]),
    ])

    log.info(
        { workers: workers.length },
        `Prosbase Worker v2.0.0 - ${workers.length} workers running`
    )
}

main().catch((error: unknown) => {
    log.fatal({ err: error }, 'Prosbase Worker failed to start')
    void flushErrorReports().then(() => process.exit(1))
})
