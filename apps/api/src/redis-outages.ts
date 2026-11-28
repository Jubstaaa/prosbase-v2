import { createLogger } from './logger.ts'

const log = createLogger('redis')

interface ConnectionEvents {
    on(event: 'error', listener: (error: Error) => void): unknown
    on(event: 'ready', listener: () => void): unknown
}

export function logOutages(name: string, client: ConnectionEvents) {
    let down = false
    client.on('error', error => {
        if (down) return
        down = true
        log.error(
            { connection: name, err: error },
            `Redis connection ${name} lost: ${error.message}`
        )
    })
    client.on('ready', () => {
        if (!down) return
        down = false
        log.info({ connection: name }, `Redis connection ${name} restored`)
    })
}
