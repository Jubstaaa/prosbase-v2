import type { JsonStore } from '@prosbase/lolesports'

import {
    ESPORTS_KEYS,
    readValidJson,
    scheduleSchema,
} from '@prosbase/lolesports'

import type { AnnouncedMarkers } from './esports-discord.ts'

import { startGuardedLoop } from '../runtime/loop.ts'
import { CATALOG_LOOP, pollCatalog } from './esports-catalog.ts'
import { LIVE_GAMES_LOOP, pollLiveGames } from './esports-live-games.ts'
import {
    RECORDER_LOOP,
    recordRecentSeries,
    retrainWinModel,
    storeSkipMemory,
    WIN_MODEL_LOOP,
} from './esports-recorder.ts'
import { pollSchedule, SCHEDULE_LOOP } from './esports-schedule.ts'

export type EsportsStore = AnnouncedMarkers & JsonStore

const RECORD_GAMES_PER_RUN = 6

export interface EsportsTasks {
    catalog: () => Promise<unknown>
    live: () => Promise<unknown>
    recorder: () => Promise<unknown>
    schedule: () => Promise<unknown>
    winModel: () => Promise<unknown>
}

const POLLING = [
    { intervalMs: 60_000, name: SCHEDULE_LOOP, task: 'schedule' },
    { intervalMs: 10_000, name: LIVE_GAMES_LOOP, task: 'live' },
    { intervalMs: 6 * 60 * 60_000, name: CATALOG_LOOP, task: 'catalog' },
] as const
const RECORDING = [
    { intervalMs: 10 * 60_000, name: RECORDER_LOOP, task: 'recorder' },
    { intervalMs: 24 * 60 * 60_000, name: WIN_MODEL_LOOP, task: 'winModel' },
] as const

export async function recordPublishedSeries(
    store: JsonStore,
    record = recordRecentSeries
) {
    const schedule = await readValidJson(
        store,
        ESPORTS_KEYS.schedule,
        scheduleSchema
    )
    return schedule
        ? record(schedule.recent, RECORD_GAMES_PER_RUN, {
              skipMemory: storeSkipMemory(store),
          })
        : 0
}

export function startEsportsLoops(
    store: EsportsStore,
    { recording }: { recording: boolean },
    overrides: Partial<EsportsTasks> = {}
) {
    const tasks = { ...defaultTasks(store), ...overrides }
    const loops = [...POLLING, ...(recording ? RECORDING : [])].map(
        ({ intervalMs, name, task }) =>
            startGuardedLoop({ intervalMs, name, run: tasks[task] })
    )
    return {
        async stop() {
            await Promise.all(loops.map(loop => loop.stop()))
        },
    }
}

function defaultTasks(store: EsportsStore): EsportsTasks {
    return {
        catalog: () => pollCatalog(store),
        live: () => pollLiveGames(store),
        recorder: () => recordPublishedSeries(store),
        schedule: () => pollSchedule(store),
        winModel: () => retrainWinModel(),
    }
}
