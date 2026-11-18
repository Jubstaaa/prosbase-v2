type LoopTrigger = 'startup' | 'interval'

interface GuardedLoopOptions {
    name: string
    intervalMs: number
    // Left out, the first run starts at once.
    startupDelayMs?: number
    // Called with no arguments, so a task with optional parameters can be passed as it is.
    run: () => Promise<unknown>
}

// Runs a task on a fixed interval and skips a tick while the previous run is still going.
// These tasks are not BullMQ jobs, so nothing else keeps a slow run from piling up on itself.
export function startGuardedLoop({ name, intervalMs, startupDelayMs, run }: GuardedLoopOptions) {
    let inFlight: Promise<void> | null = null

    const execute = async () => {
        try {
            await run()
        } catch (error) {
            console.error(`[${name}] failed`, error)
        }
    }

    const tick = (trigger: LoopTrigger) => {
        if (inFlight) {
            console.log(`[${name}] Skip ${trigger}, already running`)
            return
        }
        // Cleared in a callback, never inline: a run that throws before its first await would
        // otherwise clear the guard before it is set and leave the loop stuck on "running".
        inFlight = execute().finally(() => {
            inFlight = null
        })
    }

    let startupTimer: ReturnType<typeof setTimeout> | undefined
    if (startupDelayMs === undefined) tick('startup')
    else startupTimer = setTimeout(() => tick('startup'), startupDelayMs)
    const intervalTimer = setInterval(() => tick('interval'), intervalMs)

    return {
        // Resolves once the run in flight, if any, has finished.
        async stop() {
            clearTimeout(startupTimer)
            clearInterval(intervalTimer)
            await inFlight
        },
    }
}
