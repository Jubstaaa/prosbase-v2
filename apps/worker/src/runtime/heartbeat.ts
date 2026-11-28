import { withTimeout } from 'es-toolkit'
import { writeFile } from 'node:fs/promises'

import { createLogger } from './logger.ts'

const log = createLogger('heartbeat')

const HEARTBEAT_FILE = '/tmp/worker-heartbeat'
const HEARTBEAT_INTERVAL_MS = 30_000
const PING_TIMEOUT_MS = 5_000

export type BeatResult =
    | {
          err: unknown
          reason: 'redis-unreachable' | 'write-failed'
          written: false
      }
    | { reason: 'worker-stopped'; workers: string[]; written: false }
    | { written: true }

interface HeartbeatOptions {
    file?: string
    redis: { ping(): Promise<unknown> }

    workers?: { isRunning(): boolean; name: string }[]
    write?: (file: string, contents: string) => Promise<void>
}

type ReportLog = Record<
    'error' | 'info' | 'warn',
    (fields: object, message: string) => void
>

export async function beat({
    file = HEARTBEAT_FILE,
    redis,
    workers = [],
    write = writeFile,
}: HeartbeatOptions): Promise<BeatResult> {
    const stopped = workers
        .filter(worker => !worker.isRunning())
        .map(worker => worker.name)
    if (stopped.length > 0)
        return { reason: 'worker-stopped', workers: stopped, written: false }
    try {
        await withTimeout(() => redis.ping(), PING_TIMEOUT_MS)
    } catch (err) {
        return { err, reason: 'redis-unreachable', written: false }
    }
    try {
        await write(file, String(Date.now()))
    } catch (err) {
        return { err, reason: 'write-failed', written: false }
    }
    return { written: true }
}

export function beatReporter(
    report: ReportLog = log,
    now: () => number = Date.now
) {
    let outage: null | { reason: string; since: number } = null

    return (result: BeatResult) => {
        if (result.written) {
            if (outage)
                report.info(
                    { after: outage.reason, outageMs: now() - outage.since },
                    `Heartbeat written again after ${outage.reason}`
                )
            outage = null
            return
        }
        if (outage?.reason === result.reason) return
        outage = { reason: result.reason, since: outage?.since ?? now() }

        if (result.reason === 'worker-stopped') {
            report.error(
                { reason: result.reason, workers: result.workers },
                `Heartbeat skipped: ${result.workers.join(', ')} stopped`
            )
        } else {
            report.warn(
                { err: result.err, reason: result.reason },
                `Heartbeat skipped: ${result.reason}`
            )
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
    return () => {
        clearInterval(timer)
    }
}
