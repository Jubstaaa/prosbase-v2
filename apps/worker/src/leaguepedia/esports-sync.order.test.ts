import { afterEach, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test'
import { runEsportsSync, startEsportsSyncLoop, type EsportsSyncStep } from './esports-sync.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('esports-sync')

async function settle() {
    for (let i = 0; i < 100; i++) await Promise.resolve()
}

// Steps that record when they start and finish; each one finishes only when the test says so,
// so the test can see whether the next step waited for it.
function controlledSteps(names: string[]) {
    const events: string[] = []
    const gates = new Map(names.map((name) => [name, Promise.withResolvers<void>()]))
    const steps: EsportsSyncStep[] = names.map((name) => ({
        name,
        run: async () => {
            events.push(`${name}:start`)
            await gates.get(name)!.promise
            events.push(`${name}:end`)
        },
    }))
    const finish = async (name: string) => {
        gates.get(name)!.resolve()
        await settle()
    }
    return { events, steps, finish }
}

const STEP_NAMES = ['leagues', 'teams', 'team-leagues', 'players']

describe('runEsportsSync', () => {
    let errorLog: ReturnType<typeof spyOn<typeof log, 'error'>>
    beforeEach(() => {
        errorLog = spyOn(log, 'error').mockImplementation(() => {})
    })
    afterEach(() => errorLog.mockRestore())

    test('starts each step only after the previous one has finished', async () => {
        const { events, steps, finish } = controlledSteps(STEP_NAMES)

        const run = runEsportsSync(steps)
        await settle()
        expect(events).toEqual(['leagues:start'])
        await finish('leagues')
        expect(events).toEqual(['leagues:start', 'leagues:end', 'teams:start'])
        await finish('teams')
        await finish('team-leagues')
        await finish('players')
        await run

        expect(events).toEqual([
            'leagues:start',
            'leagues:end',
            'teams:start',
            'teams:end',
            'team-leagues:start',
            'team-leagues:end',
            'players:start',
            'players:end',
        ])
    })

    test('a failed step is logged, later steps still run, and the run rejects naming it', async () => {
        const ran: string[] = []
        const steps: EsportsSyncStep[] = [
            { name: 'leagues', run: () => Promise.reject(new Error('wiki answered 503')) },
            { name: 'teams', run: () => Promise.resolve(void ran.push('teams')) },
        ]

        await expect(runEsportsSync(steps)).rejects.toThrow('leagues')

        expect(ran).toEqual(['teams'])
        expect(errorLog).toHaveBeenCalledTimes(1)
        expect((errorLog.mock.calls[0]![0] as { err: Error }).err.message).toBe('wiki answered 503')
    })
})

describe('startEsportsSyncLoop', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    test('the first run after startup does team-leagues and players only once teams are stored', async () => {
        const { events, steps, finish } = controlledSteps(STEP_NAMES)
        const loop = startEsportsSyncLoop(steps)

        jest.advanceTimersByTime(60_000)
        await settle()
        expect(events).toEqual(['leagues:start'])
        await finish('leagues')
        // Teams take minutes on a fresh database; nothing else may start meanwhile.
        jest.advanceTimersByTime(10 * 60_000)
        await settle()
        expect(events).toEqual(['leagues:start', 'leagues:end', 'teams:start'])
        await finish('teams')
        await finish('team-leagues')
        await finish('players')
        await loop.stop()

        expect(events.indexOf('team-leagues:start')).toBeGreaterThan(events.indexOf('teams:end'))
        expect(events.indexOf('players:start')).toBeGreaterThan(events.indexOf('teams:end'))
    })
})
