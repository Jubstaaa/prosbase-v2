import { createLogger } from './logger.ts'

const log = createLogger('redis')

interface ConnectionEvents {
    on(event: 'error', listener: (error: Error) => void): unknown
    on(event: 'ready', listener: () => void): unknown
}

// Without an 'error' listener ioredis prints "Unhandled error event" for every reconnect attempt.
// One line per outage is enough: the client retries on its own, and the cache and rate-limit
// middleware already report what the outage means for requests.
export function logOutages(name: string, client: ConnectionEvents) {
    let down = false
    client.on('error', (error) => {
        if (down) return
        down = true
        log.error({ err: error, connection: name }, `Redis connection ${name} lost: ${error.message}`)
    })
    client.on('ready', () => {
        if (!down) return
        down = false
        log.info({ connection: name }, `Redis connection ${name} restored`)
    })
}
