import { createOutageLogger } from './lib/outage-logger.ts'
import { createLogger } from './logger.ts'

const log = createLogger('redis')

interface ConnectionEvents {
    on(event: 'error', listener: (error: Error) => void): unknown
    on(event: 'ready', listener: () => void): unknown
}

export function logOutages(name: string, client: ConnectionEvents) {
    const outage = createOutageLogger(log)
    client.on('error', error => {
        outage.failed(
            { connection: name, err: error },
            `Redis connection ${name} lost: ${error.message}`
        )
    })
    client.on('ready', () => {
        outage.worked(`Redis connection ${name} restored`, {
            connection: name,
        })
    })
}
