// Match worker: turns collected match ids into probuilds. It runs as its own process so a
// memory-hungry job elsewhere in the main worker cannot stall it into BullMQ lock expiry.
import { matchProcessWorker } from './workers/match-process.ts'
import { superviseWorkers } from './worker-events.ts'

superviseWorkers([matchProcessWorker])
console.log('Prosbase match worker running')
