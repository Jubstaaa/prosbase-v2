import { writeFile } from 'node:fs/promises'
import { withTimeout } from 'es-toolkit'
import { createLogger } from './logger.ts'

const log = createLogger('heartbeat')

// Read by the compose healthcheck, which fails once the file is older than 90 s (three beats).
const HEARTBEAT_FILE = '/tmp/worker-heartbeat'
const HEARTBEAT_INTERVAL_MS = 30_000
const PING_TIMEOUT_MS = 5_000

interface HeartbeatOptions {
    redis: { ping(): Promise<unknown> }
    // A BullMQ worker that stopped (closed after an unrecoverable error) still leaves the
    // process and the Redis connection up, so each one has to be checked on its own.
    workers?: { name: string; isRunning(): boolean }[]
    file?: string
    write?: (file: string, contents: string) => Promise<void>
}

export type BeatResult =
    | { written: true }
    | { written: false; reason: 'worker-stopped'; workers: string[] }
    | { written: false; reason: 'redis-unreachable' | 'write-failed'; err: unknown }

// One beat: writes the current time only when Redis answers and every consumer runs. A process
// that is up but cannot reach Redis is as useless as a crashed one. Docker does not restart an
// unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.
export async function beat({ redis, workers = [], file = HEARTBEAT_FILE, write = writeFile }: HeartbeatOptions): Promise<BeatResult> {
    const stopped = workers.filter((worker) => !worker.isRunning()).map((worker) => worker.name)
    if (stopped.length > 0) return { written: false, reason: 'worker-stopped', workers: stopped }
    try {
        await withTimeout(() => redis.ping(), PING_TIMEOUT_MS)
    } catch (err) {
        return { written: false, reason: 'redis-unreachable', err }
    }
    try {
        await write(file, String(Date.now()))
    } catch (err) {
        return { written: false, reason: 'write-failed', err }
    }
    return { written: true }
}

type ReportLog = Record<'error' | 'warn' | 'info', (fields: object, message: string) => void>

// Without a line the container just turns unhealthy with no reason given. A beat runs every
// 30 s, so only the start of an outage, a change of its cause and the recovery are logged.
// A stopped worker is an error: unlike a Redis blip it does not come back by itself.
export function beatReporter(report: ReportLog = log, now: () => number = Date.now) {
    let outage: { reason: string; since: number } | null = null

    return (result: BeatResult) => {
        if (result.written) {
            if (outage)
                report.info({ after: outage.reason, outageMs: now() - outage.since }, `Heartbeat written again after ${outage.reason}`)
            outage = null
            return
        }
        if (outage?.reason === result.reason) return
        outage = { reason: result.reason, since: outage?.since ?? now() }

        if (result.reason === 'worker-stopped') {
            report.error({ reason: result.reason, workers: result.workers }, `Heartbeat skipped: ${result.workers.join(', ')} stopped`)
        } else {
            report.warn({ reason: result.reason, err: result.err }, `Heartbeat skipped: ${result.reason}`)
        }
    }
}

export function startHeartbeat(options: HeartbeatOptions) {
    const report = beatReporter()
    const tick = () => {
        beat(options)
            .then(report)
            .catch((error: unknown) => {
                log.error({ err: error }, 'Heartbeat check failed')
            })
    }
    tick()
    const timer = setInterval(tick, HEARTBEAT_INTERVAL_MS)
    timer.unref()
    return () => clearInterval(timer)
}
