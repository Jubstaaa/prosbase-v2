import { createLogger } from './logger.ts'

interface GuardedLoopOptions {
    intervalMs: number
    name: string

    run: () => Promise<unknown>

    startupDelayMs?: number
}

type LoopTrigger = 'interval' | 'startup'

export function startGuardedLoop({
    intervalMs,
    name,
    run,
    startupDelayMs,
}: GuardedLoopOptions) {
    const log = createLogger(name)
    let inFlight: null | Promise<void> = null

    const execute = async () => {
        try {
            await run()
        } catch (error) {
            log.error({ err: error }, 'Run failed')
        }
    }

    const tick = (trigger: LoopTrigger) => {
        if (inFlight) {
            log.debug({ trigger }, `Skip ${trigger}, already running`)
            return
        }

        inFlight = execute().finally(() => {
            inFlight = null
        })
    }

    let startupTimer: ReturnType<typeof setTimeout> | undefined
    if (startupDelayMs === undefined) tick('startup')
    else
        startupTimer = setTimeout(() => {
            tick('startup')
        }, startupDelayMs)
    const intervalTimer = setInterval(() => {
        tick('interval')
    }, intervalMs)

    return {
        async stop() {
            clearTimeout(startupTimer)
            clearInterval(intervalTimer)
            await inFlight
        },
    }
}
