// Match worker: turns collected match ids into probuilds. It runs as its own process so a
// memory-hungry job elsewhere in the main worker cannot stall it into BullMQ lock expiry.
import { ensureIndexes, mongo } from '@prosbase/match-db'
import { matchWorkerEnvSchema, parseWorkerEnv } from './env.ts'
import { snapshotHeapOnSignal } from './heap-snapshot.ts'
import { startHeartbeat } from './heartbeat.ts'
import { redis } from './redis.ts'
import { shutdownOnSignal } from './shutdown.ts'
import { createMatchProcessWorker } from './workers/match-process.ts'
import { superviseWorkers } from './worker-events.ts'

snapshotHeapOnSignal('match-worker')

try {
    parseWorkerEnv(matchWorkerEnvSchema, process.env)
    await ensureIndexes()
} catch (error) {
    console.error('Prosbase match worker failed to start')
    console.error(error)
    process.exit(1)
}

const matchProcessWorker = createMatchProcessWorker(redis)

superviseWorkers([matchProcessWorker])
startHeartbeat({ redis, isRunning: () => matchProcessWorker.isRunning() })

shutdownOnSignal([() => matchProcessWorker.close(), () => Promise.all([redis.quit(), mongo.client.close()])])

console.log('Prosbase match worker running')
