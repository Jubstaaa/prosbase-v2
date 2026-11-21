import { ESPORTS_KEYS, readValidJson, scheduleSchema } from '@prosbase/lolesports'
import type { JsonStore } from '@prosbase/lolesports'
import { startGuardedLoop } from '../runtime/loop.ts'
import { CATALOG_LOOP, pollCatalog } from './esports-catalog.ts'
import type { AnnouncedMarkers } from './esports-discord.ts'
import { LIVE_GAMES_LOOP, pollLiveGames } from './esports-live-games.ts'
import { RECORDER_LOOP, WIN_MODEL_LOOP, recordRecentSeries, retrainWinModel, storeSkipMemory } from './esports-recorder.ts'
import { SCHEDULE_LOOP, pollSchedule } from './esports-schedule.ts'

// What every loop's task reads and writes; the schedule also sets announcement markers.
export type EsportsStore = JsonStore & AnnouncedMarkers

const RECORD_GAMES_PER_RUN = 6

export interface EsportsTasks {
    schedule: () => Promise<unknown>
    live: () => Promise<unknown>
    catalog: () => Promise<unknown>
    recorder: () => Promise<unknown>
    winModel: () => Promise<unknown>
}

// A loop is named like its task's logger, so a run's failure and its own lines share a module.
const POLLING = [
    { task: 'schedule', name: SCHEDULE_LOOP, intervalMs: 60_000 },
    { task: 'live', name: LIVE_GAMES_LOOP, intervalMs: 10_000 },
    { task: 'catalog', name: CATALOG_LOOP, intervalMs: 6 * 60 * 60_000 },
] as const
const RECORDING = [
    { task: 'recorder', name: RECORDER_LOOP, intervalMs: 10 * 60_000 },
    { task: 'winModel', name: WIN_MODEL_LOOP, intervalMs: 24 * 60 * 60_000 },
] as const

// The recent series of the schedule the schedule loop last published.
export async function recordPublishedSeries(store: JsonStore, record = recordRecentSeries) {
    const schedule = await readValidJson(store, ESPORTS_KEYS.schedule, scheduleSchema)
    return schedule ? record(schedule.recent, RECORD_GAMES_PER_RUN, { skipMemory: storeSkipMemory(store) }) : 0
}

function defaultTasks(store: EsportsStore): EsportsTasks {
    return {
        schedule: () => pollSchedule(store),
        live: () => pollLiveGames(store),
        catalog: () => pollCatalog(store),
        recorder: () => recordPublishedSeries(store),
        winModel: () => retrainWinModel(),
    }
}

// Polling needs only Redis. Recording and retraining write to Postgres, which review
// environments read from production and must leave alone.
export function startEsportsLoops(store: EsportsStore, { recording }: { recording: boolean }, overrides: Partial<EsportsTasks> = {}) {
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
