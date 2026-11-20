import {
    ESPORTS_KEYS,
    advanceGameEvents,
    fetchLatestWindow as defaultFetchLatestWindow,
    fetchWindow as defaultFetchWindow,
    gameEventCursorSchema,
    isSettledFrame,
    liveGameRefSchema,
    loadGameSnapshot as defaultLoadGameSnapshot,
    readValidJson,
    startGameEvents,
    writeJson,
} from '@prosbase/lolesports'
import type { JsonStore, LiveGameRef, RawWindow } from '@prosbase/lolesports'
import { z } from 'zod'
import { createLogger } from '../runtime/logger.ts'
import { appendGameEvents } from './recorded-events.ts'

// Named like the loop that runs it, so the loop's failures and these lines share a module.
const log = createLogger('esports-live')

const LIVE_SNAPSHOT_TTL_S = 3 * 60
const EVENTS_TTL_S = 14 * 24 * 60 * 60

const liveGameRefs = z.array(liveGameRefSchema)

export interface LiveGamesDeps {
    loadGameSnapshot: (gameId: string, teamCodes: Map<string, string>) => ReturnType<typeof defaultLoadGameSnapshot>
    fetchLatestWindow: (gameId: string) => ReturnType<typeof defaultFetchLatestWindow>
    fetchWindow: (gameId: string) => ReturnType<typeof defaultFetchWindow>
    now: () => number
}

const defaultDeps: LiveGamesDeps = {
    loadGameSnapshot: (gameId, teamCodes) => defaultLoadGameSnapshot(gameId, teamCodes),
    fetchLatestWindow: (gameId) => defaultFetchLatestWindow(gameId),
    fetchWindow: (gameId) => defaultFetchWindow(gameId),
    now: () => Date.now(),
}

// A game's events are recorded until its feed reaches the last frame, which can be minutes
// after Riot's schedule has already called the game finished. Returns whether to keep
// following the game.
async function recordGameEvents(store: JsonStore, ref: LiveGameRef, window: RawWindow | undefined, deps: LiveGamesDeps) {
    const latest = window ?? (await deps.fetchLatestWindow(ref.gameId).then((res) => (res.status === 'ok' ? res.data : undefined)))
    const cursorKey = ESPORTS_KEYS.eventCursor(ref.gameId)
    let cursor = await readValidJson(store, cursorKey, gameEventCursorSchema)
    if (!cursor) {
        const first = await deps.fetchWindow(ref.gameId)
        const startedAt = first.status === 'ok' ? first.data.frames?.[0]?.rfc460Timestamp : undefined
        const baseline = latest?.frames?.[0]
        // Stats switched off: nothing to follow, and a live game is offered again next poll.
        if (!startedAt || !baseline) return false
        cursor = startGameEvents(startedAt, baseline)
    }

    if (latest) {
        const result = advanceGameEvents(cursor, latest, new Map(Object.entries(ref.teamCodes)))
        cursor = result.cursor
        // The cursor stays where it was when the history could not be read, so these frames
        // are diffed again next poll instead of their events being lost.
        if (result.events.length > 0 && !(await appendGameEvents(store, ref.gameId, result.events, EVENTS_TTL_S))) return true
    }
    await writeJson(store, cursorKey, cursor, EVENTS_TTL_S)
    return !isSettledFrame(cursor.frameState, cursor.frameAt, deps.now())
}

export async function pollLiveGames(store: JsonStore, overrides: Partial<LiveGamesDeps> = {}) {
    const deps = { ...defaultDeps, ...overrides }
    const [liveGames, eventGames] = await Promise.all([
        readValidJson(store, ESPORTS_KEYS.liveGames, liveGameRefs),
        readValidJson(store, ESPORTS_KEYS.eventGames, liveGameRefs),
    ])
    const liveIds = new Set((liveGames ?? []).map((ref) => ref.gameId))
    const windows = new Map<string, RawWindow>()

    await Promise.all(
        (liveGames ?? []).map(async (ref) => {
            const result = await deps.loadGameSnapshot(ref.gameId, new Map(Object.entries(ref.teamCodes)))
            if (result.status === 'ok') {
                await writeJson(store, ESPORTS_KEYS.liveSnapshot(ref.gameId), result.snapshot, LIVE_SNAPSHOT_TTL_S)
                if (result.window) windows.set(ref.gameId, result.window)
            } else if (result.status === 'error') {
                log.warn({ gameId: ref.gameId }, `Game ${ref.gameId}: ${result.reason}`)
            }
        }),
    )

    const following = [...(liveGames ?? []), ...(eventGames ?? []).filter((ref) => !liveIds.has(ref.gameId))]
    const open = await Promise.all(
        following.map((ref) =>
            recordGameEvents(store, ref, windows.get(ref.gameId), deps).catch((err: unknown) => {
                log.warn({ err, gameId: ref.gameId }, `Recording events for game ${ref.gameId} failed`)
                return true
            }),
        ),
    )
    await writeJson(
        store,
        ESPORTS_KEYS.eventGames,
        following.filter((_, i) => open[i]),
        EVENTS_TTL_S,
    )
}
