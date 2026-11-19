import { createLogger } from './logger.ts'

const log = createLogger('shutdown')

// Compose gives workers a 30 second stop_grace_period before SIGKILL; finishing well inside it
// keeps the exit clean while leaving room for a slow Redis quit.
const SHUTDOWN_TIMEOUT_MS = 8000

type ShutdownStep = () => unknown

// Steps run one after another, so work can be drained before the connections it uses are
// closed. Put steps that may run side by side into one step.
export async function runShutdown(steps: ShutdownStep[], timeoutMs = SHUTDOWN_TIMEOUT_MS) {
    let timer: ReturnType<typeof setTimeout> | undefined

    const timedOut = new Promise<void>((resolve) => {
        timer = setTimeout(() => {
            log.error({ timeoutMs }, `Shutdown did not finish within ${timeoutMs}ms, exiting anyway`)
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
            void runShutdown(steps).then(() => process.exit(0))
        })
    }
}
