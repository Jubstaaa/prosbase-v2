import { writeFile } from 'node:fs/promises'
import { withTimeout } from 'es-toolkit'
import { createLogger } from './logger.ts'

const log = createLogger('heartbeat')

// Read by the compose healthcheck, which fails once the file is older than STALE_AFTER_MS.
export const HEARTBEAT_FILE = '/tmp/worker-heartbeat'
export const HEARTBEAT_INTERVAL_MS = 30_000
export const STALE_AFTER_MS = 90_000
const PING_TIMEOUT_MS = 5_000

interface HeartbeatOptions {
    redis: { ping(): Promise<unknown> }
    // A BullMQ worker that stopped (closed after an unrecoverable error) still leaves the
    // process and the Redis connection up, so it has to be checked on its own.
    isRunning?: () => boolean
    file?: string
    write?: (file: string, contents: string) => Promise<void>
}

// One beat: writes the current time only when Redis answers and every consumer runs. A process
// that is up but cannot reach Redis is as useless as a crashed one. Docker does not restart an
// unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.
export async function beat({ redis, isRunning = () => true, file = HEARTBEAT_FILE, write = writeFile }: HeartbeatOptions) {
    if (!isRunning()) return false
    try {
        await withTimeout(() => redis.ping(), PING_TIMEOUT_MS)
    } catch {
        return false
    }
    await write(file, String(Date.now()))
    return true
}

export function startHeartbeat(options: HeartbeatOptions) {
    const tick = () => {
        beat(options).catch((error: unknown) => {
            log.error({ err: error }, 'Could not write the heartbeat file')
        })
    }
    tick()
    const timer = setInterval(tick, HEARTBEAT_INTERVAL_MS)
    timer.unref()
    return () => clearInterval(timer)
}
