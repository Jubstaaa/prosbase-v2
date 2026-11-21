import { afterEach, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test'
import { runEsportsSync, startEsportsSyncLoop, SYNC_STEPS, type EsportsSyncStep, type SyncHealthStore } from './esports-sync.ts'
import { createLogger } from '../runtime/logger.ts'

const log = createLogger('esports-sync')

async function settle() {
    for (let i = 0; i < 100; i++) await Promise.resolve()
}

const SHIPPED_NAMES = ['leagues', 'teams', 'team-leagues', 'players']
const SHIPPED_DEPENDENCIES: Record<string, string[]> = { 'team-leagues': ['leagues', 'teams'], players: ['teams'] }

// Steps named and wired like the shipped ones that record when they start and finish; each
// finishes only when the test says so, so the test can see whether the next one waited.
function controlledSteps() {
    const events: string[] = []
    const gates = new Map(SHIPPED_NAMES.map((name) => [name, Promise.withResolvers<void>()]))
    const steps: EsportsSyncStep[] = SHIPPED_NAMES.map((name) => ({
        name,
        dependsOn: SHIPPED_DEPENDENCIES[name],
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

function memoryHealth(initial: Record<string, number> = {}) {
    const recorded: Record<string, number> = { ...initial }
    const store: SyncHealthStore = {
        lastSuccess: () => Promise.resolve({ ...recorded }),
        recordSuccess: (step, at) => Promise.resolve(void (recorded[step] = at)),
    }
    return { recorded, store }
}

let errorLog: ReturnType<typeof spyOn<typeof log, 'error'>>
let warnLog: ReturnType<typeof spyOn<typeof log, 'warn'>>
beforeEach(() => {
    errorLog = spyOn(log, 'error').mockImplementation(() => {})
    warnLog = spyOn(log, 'warn').mockImplementation(() => {})
})
afterEach(() => {
    errorLog.mockRestore()
    warnLog.mockRestore()
})

describe('SYNC_STEPS', () => {
    // Team-leagues and players resolve wiki team names to stored teams; run before them, every
    // player was saved without a team.
    test('runs leagues, teams, team-leagues, players, each after what it reads', () => {
        expect(SYNC_STEPS.map((step) => step.name)).toEqual(SHIPPED_NAMES)
        expect(Object.fromEntries(SYNC_STEPS.filter((step) => step.dependsOn).map((step) => [step.name, step.dependsOn]))).toEqual(
            SHIPPED_DEPENDENCIES,
        )
    })
})

describe('runEsportsSync', () => {
    test('starts each step only after the previous one has finished', async () => {
        const { events, steps, finish } = controlledSteps()

        const run = runEsportsSync({ steps })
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

    // A half-written teams table would make the players upsert reset every player's team to null.
    test('skips the steps that depend on a failed one and runs the rest', async () => {
        const ran: string[] = []
        const step = (name: string, dependsOn?: string[], fails = false): EsportsSyncStep => ({
            name,
            dependsOn,
            run: () => (fails ? Promise.reject(new Error('wiki answered 503')) : Promise.resolve(void ran.push(name))),
        })
        const steps = [
            step('leagues'),
            step('teams', undefined, true),
            step('team-leagues', ['leagues', 'teams']),
            step('players', ['teams']),
        ]

        const failure = await runEsportsSync({ steps }).catch((error: unknown) => error)

        expect(ran).toEqual(['leagues'])
        expect(failure).toBeInstanceOf(AggregateError)
        expect((failure as AggregateError).message).toBe('Esports sync steps failed: teams; skipped: team-leagues, players')
        const [cause] = (failure as AggregateError).errors as Error[]
        expect(cause!.message).toBe('teams sync failed')
        expect((cause!.cause as Error).message).toBe('wiki answered 503')
        expect(errorLog).toHaveBeenCalledTimes(1)
        expect(errorLog.mock.calls[0]![0]).toMatchObject({ step: 'teams' })
    })

    test('a step after a skipped one is skipped too', async () => {
        const ran: string[] = []
        const steps: EsportsSyncStep[] = [
            { name: 'a', run: () => Promise.reject(new Error('down')) },
            { name: 'b', dependsOn: ['a'], run: () => Promise.resolve(void ran.push('b')) },
            { name: 'c', dependsOn: ['b'], run: () => Promise.resolve(void ran.push('c')) },
        ]

        await expect(runEsportsSync({ steps })).rejects.toThrow('Esports sync steps failed: a; skipped: b, c')
        expect(ran).toEqual([])
    })

    test('stops between steps once aborted, letting the current one finish', async () => {
        const { events, steps, finish } = controlledSteps()
        const controller = new AbortController()

        const run = runEsportsSync({ steps, signal: controller.signal })
        await settle()
        controller.abort()
        await finish('leagues')
        await run

        expect(events).toEqual(['leagues:start', 'leagues:end'])
    })

    test('records when each step last succeeded', async () => {
        const { recorded, store } = memoryHealth()
        const steps: EsportsSyncStep[] = [
            { name: 'leagues', run: () => Promise.resolve() },
            { name: 'teams', run: () => Promise.reject(new Error('down')) },
        ]

        await runEsportsSync({ steps, health: store, now: () => 1_000 }).catch(() => {})

        expect(recorded).toEqual({ leagues: 1_000 })
    })

    // A Leaguepedia outage that outlasts a daily run shows up in the logs instead of only as
    // ageing data on the site.
    test('warns about a step whose last success is more than two days old', async () => {
        const day = 24 * 60 * 60 * 1000
        const now = 10 * day
        const { store } = memoryHealth({ leagues: now - day, teams: now - 3 * day })
        const steps: EsportsSyncStep[] = [
            { name: 'leagues', run: () => Promise.resolve() },
            { name: 'teams', run: () => Promise.resolve() },
        ]

        await runEsportsSync({ steps, health: store, now: () => now })

        expect(warnLog).toHaveBeenCalledTimes(1)
        expect(warnLog.mock.calls[0]![0]).toMatchObject({ step: 'teams' })
        expect(warnLog.mock.calls[0]![1]).toBe('teams last succeeded 72 h ago')
    })

    test('a health store that fails is logged and does not fail the sync', async () => {
        const store: SyncHealthStore = {
            lastSuccess: () => Promise.reject(new Error('redis down')),
            recordSuccess: () => Promise.reject(new Error('redis down')),
        }
        let ran = false

        await runEsportsSync({ steps: [{ name: 'leagues', run: () => Promise.resolve(void (ran = true)) }], health: store })

        expect(ran).toBe(true)
        expect(warnLog).toHaveBeenCalledTimes(2)
    })
})

describe('startEsportsSyncLoop', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    test('the startup run holds team-leagues and players back while teams take minutes', async () => {
        const { events, steps, finish } = controlledSteps()
        const loop = startEsportsSyncLoop({ steps })

        jest.advanceTimersByTime(60_000)
        await settle()
        expect(events).toEqual(['leagues:start'])
        await finish('leagues')
        jest.advanceTimersByTime(10 * 60_000)
        await settle()
        expect(events).toEqual(['leagues:start', 'leagues:end', 'teams:start'])
        await finish('teams')
        await finish('team-leagues')
        await finish('players')
        await loop.stop()

        expect(events.slice(4)).toEqual(['team-leagues:start', 'team-leagues:end', 'players:start', 'players:end'])
    })

    // The worker gets 30 s to stop; the whole sequence takes minutes.
    test('stop waits for the current step only', async () => {
        const { events, steps, finish } = controlledSteps()
        const loop = startEsportsSyncLoop({ steps })
        jest.advanceTimersByTime(60_000)
        await settle()

        const stopped = loop.stop()
        await finish('leagues')
        await stopped

        expect(events).toEqual(['leagues:start', 'leagues:end'])
    })
})
