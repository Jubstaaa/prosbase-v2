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
    // process and the Redis connection up, so it has to be checked on its own.
    isRunning?: () => boolean
    file?: string
    write?: (file: string, contents: string) => Promise<void>
}

export type BeatResult =
    { written: true } | { written: false; reason: 'worker-stopped' } | { written: false; reason: 'redis-unreachable'; err: unknown }

// One beat: writes the current time only when Redis answers and every consumer runs. A process
// that is up but cannot reach Redis is as useless as a crashed one. Docker does not restart an
// unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.
export async function beat({
    redis,
    isRunning = () => true,
    file = HEARTBEAT_FILE,
    write = writeFile,
}: HeartbeatOptions): Promise<BeatResult> {
    if (!isRunning()) return { written: false, reason: 'worker-stopped' }
    try {
        await withTimeout(() => redis.ping(), PING_TIMEOUT_MS)
    } catch (err) {
        return { written: false, reason: 'redis-unreachable', err }
    }
    await write(file, String(Date.now()))
    return { written: true }
}

type ReportLog = { warn(fields: object, message: string): void; info(fields: object, message: string): void }

// Without a line the container just turns unhealthy with no reason given. A beat runs every
// 30 s, so only the start of an outage, a change of its reason and the recovery are logged.
export function beatReporter(report: ReportLog = log) {
    let failing: string | null = null

    return (result: BeatResult) => {
        if (result.written) {
            if (failing) report.info({ after: failing }, `Heartbeat written again after ${failing}`)
            failing = null
            return
        }
        if (failing === result.reason) return
        failing = result.reason
        report.warn({ reason: result.reason, err: 'err' in result ? result.err : undefined }, `Heartbeat skipped: ${result.reason}`)
    }
}

export function startHeartbeat(options: HeartbeatOptions) {
    const report = beatReporter()
    const tick = () => {
        beat(options)
            .then(report)
            .catch((error: unknown) => {
                log.error({ err: error }, 'Could not write the heartbeat file')
            })
    }
    tick()
    const timer = setInterval(tick, HEARTBEAT_INTERVAL_MS)
    timer.unref()
    return () => clearInterval(timer)
}
