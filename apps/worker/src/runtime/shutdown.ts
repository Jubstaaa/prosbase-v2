import { flushErrorReports } from '@prosbase/shared/error-reporting'

import { createLogger } from './logger.ts'

const log = createLogger('shutdown')

const SHUTDOWN_TIMEOUT_MS = 8000

type ShutdownStep = () => unknown

export async function runShutdown(
    steps: ShutdownStep[],
    timeoutMs = SHUTDOWN_TIMEOUT_MS
) {
    let timer: ReturnType<typeof setTimeout> | undefined

    const timedOut = new Promise<void>(resolve => {
        timer = setTimeout(() => {
            log.error(
                { timeoutMs },
                `Shutdown did not finish within ${timeoutMs}ms, exiting anyway`
            )
            resolve()
        }, timeoutMs)
    })

    const runSteps = async () => {
        for (const step of steps) {
            try {
                await step()
            } catch (error) {
                log.error({ err: error }, 'Shutdown step failed')
            }
        }
    }

    await Promise.race([runSteps(), timedOut])
    clearTimeout(timer)
}

export function shutdownOnSignal(steps: ShutdownStep[]) {
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
        process.once(signal, () => {
            log.info({ signal }, `${signal} received, shutting down`)
            void runShutdown([...steps, flushErrorReports]).then(() =>
                process.exit(0)
            )
        })
    }
}
