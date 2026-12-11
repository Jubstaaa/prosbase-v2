import { ensureIndexes, mongo } from '@prosbase/match-db'
import {
    flushErrorReports,
    initErrorReporting,
} from '@prosbase/shared/error-reporting'

import { matchWorkerEnvSchema, parseWorkerEnv } from './runtime/env.ts'
import { snapshotHeapOnSignal } from './runtime/heap-snapshot.ts'
import { startHeartbeat } from './runtime/heartbeat.ts'
import { createLogger } from './runtime/logger.ts'
import { redis } from './runtime/redis.ts'
import { shutdownOnSignal } from './runtime/shutdown.ts'
import { superviseWorkers } from './runtime/worker-events.ts'
import { createMatchProcessWorker } from './workers/match-process.ts'

const log = createLogger('match-worker')

snapshotHeapOnSignal('match-worker')

try {
    const env = parseWorkerEnv(matchWorkerEnvSchema, process.env)
    initErrorReporting('match-worker', env.GLITCHTIP_DSN)
    await ensureIndexes()
} catch (error) {
    log.fatal({ err: error }, 'Prosbase match worker failed to start')
    await flushErrorReports()
    process.exit(1)
}

const matchProcessWorker = createMatchProcessWorker(redis)

superviseWorkers([matchProcessWorker])
startHeartbeat({ redis, workers: [matchProcessWorker] })

shutdownOnSignal([
    () => matchProcessWorker.close(),
    () => Promise.all([redis.quit(), mongo.client.close()]),
])

log.info('Prosbase match worker running')
