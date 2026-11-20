import { startGuardedLoop } from '../runtime/loop.ts'
import { pollCatalog } from './esports-catalog.ts'
import { pollLiveGames } from './esports-live-games.ts'
import { recordFinishedSeries, retrainWinModel } from './esports-recorder.ts'
import { pollSchedule } from './esports-schedule.ts'
import type { ScheduleStore } from './esports-schedule.ts'

const RECORD_GAMES_PER_RUN = 6

export interface EsportsTasks {
    schedule: () => Promise<unknown>
    live: () => Promise<unknown>
    catalog: () => Promise<unknown>
    recorder: () => Promise<unknown>
    winModel: () => Promise<unknown>
}

// Each loop's name is also its logger module, shared with the lines its task writes.
const POLLING = [
    { task: 'schedule', name: 'esports-schedule', intervalMs: 60_000 },
    { task: 'live', name: 'esports-live', intervalMs: 10_000 },
    { task: 'catalog', name: 'esports-catalog', intervalMs: 6 * 60 * 60_000 },
] as const
const RECORDING = [
    { task: 'recorder', name: 'esports-recorder', intervalMs: 10 * 60_000 },
    { task: 'winModel', name: 'esports-win-model', intervalMs: 24 * 60 * 60_000 },
] as const

function defaultTasks(store: ScheduleStore): EsportsTasks {
    return {
        schedule: () => pollSchedule(store),
        live: () => pollLiveGames(store),
        catalog: () => pollCatalog(store),
        recorder: () => recordFinishedSeries(store, RECORD_GAMES_PER_RUN),
        winModel: () => retrainWinModel(),
    }
}

// Polling needs only Redis. Recording and retraining write to Postgres, which review
// environments read from production and must leave alone.
export function startEsportsLoops(store: ScheduleStore, { recording }: { recording: boolean }, overrides: Partial<EsportsTasks> = {}) {
    const tasks = { ...defaultTasks(store), ...overrides }
    const loops = [...POLLING, ...(recording ? RECORDING : [])].map(({ task, name, intervalMs }) =>
        startGuardedLoop({ name, intervalMs, run: tasks[task] }),
    )
    return {
        async stop() {
            await Promise.all(loops.map((loop) => loop.stop()))
        },
    }
}
