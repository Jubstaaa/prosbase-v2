// Match worker: turns collected match ids into probuilds. It runs as its own process so a
// memory-hungry job elsewhere in the main worker cannot stall it into BullMQ lock expiry.
import { ensureIndexes } from '@prosbase/match-db'
import { matchProcessWorker } from './workers/match-process.ts'
import { superviseWorkers } from './worker-events.ts'

try {
    await ensureIndexes()
} catch (error) {
    console.error('Prosbase match worker failed to start')
    console.error(error)
    process.exit(1)
}

superviseWorkers([matchProcessWorker])
console.log('Prosbase match worker running')
