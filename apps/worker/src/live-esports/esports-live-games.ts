import {
    ESPORTS_KEYS,
    advanceGameEvents,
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
import { reportGivenUpGame } from './esports-discord.ts'
import { defaultFeedDeps } from './feed-deps.ts'
import type { FeedDeps } from './feed-deps.ts'
import { appendGameEvents } from './recorded-events.ts'

export const LIVE_GAMES_LOOP = 'esports-live'
const log = createLogger(LIVE_GAMES_LOOP)

const LIVE_SNAPSHOT_TTL_S = 3 * 60
const EVENTS_TTL_S = 14 * 24 * 60 * 60

// A game whose recording throws on every poll would otherwise cost feed calls every 10 s
// for as long as the list is rewritten; 90 polls is a quarter of an hour. A game given up on
// stays listed, without feed calls, while the schedule still offers it as live, so the next
// poll does not start it again from zero.
const MAX_RECORDING_FAILURES = 90

const liveGameRefs = z.array(liveGameRefSchema)
// Only this worker reads the followed list, so it can carry the failure count with each game.
const followedGames = z.array(liveGameRefSchema.extend({ recordingFailures: z.number().int().nonnegative().optional() }))
type FollowedGame = LiveGameRef & { recordingFailures: number }

export interface LiveGamesDeps extends FeedDeps {
    loadGameSnapshot: (gameId: string, teamCodes: Map<string, string>) => ReturnType<typeof defaultLoadGameSnapshot>
    reportGivenUp: (game: LiveGameRef, failures: number) => Promise<void>
}

const defaultDeps: LiveGamesDeps = {
    ...defaultFeedDeps,
    loadGameSnapshot: (gameId, teamCodes) => defaultLoadGameSnapshot(gameId, teamCodes),
    reportGivenUp: (game, failures) => reportGivenUpGame(game, failures),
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

// The game as it should be followed next poll, or null once there is nothing left to follow.
async function followGame(store: JsonStore, game: FollowedGame, isLive: boolean, window: RawWindow | undefined, deps: LiveGamesDeps) {
    const givenUp = { ...game, recordingFailures: MAX_RECORDING_FAILURES }
    if (game.recordingFailures >= MAX_RECORDING_FAILURES) return isLive ? givenUp : null
    try {
        const open = await recordGameEvents(store, game, window, deps)
        return open ? { ...game, recordingFailures: 0 } : null
    } catch (err) {
        const recordingFailures = game.recordingFailures + 1
        if (recordingFailures >= MAX_RECORDING_FAILURES) {
            log.warn(
                { gameId: game.gameId, failures: recordingFailures },
                `Giving up on events for game ${game.gameId} after ${recordingFailures} failed polls`,
            )
            await deps.reportGivenUp(game, recordingFailures)
            return isLive ? givenUp : null
        }
        log.warn({ err, gameId: game.gameId }, `Recording events for game ${game.gameId} failed`)
        return { ...game, recordingFailures }
    }
}

export async function pollLiveGames(store: JsonStore, overrides: Partial<LiveGamesDeps> = {}) {
    const deps = { ...defaultDeps, ...overrides }
    const [liveGames, eventGames] = await Promise.all([
        readValidJson(store, ESPORTS_KEYS.liveGames, liveGameRefs),
        readValidJson(store, ESPORTS_KEYS.eventGames, followedGames),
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

    const failures = new Map((eventGames ?? []).map((game) => [game.gameId, game.recordingFailures ?? 0]))
    const following: FollowedGame[] = [...(liveGames ?? []), ...(eventGames ?? []).filter((ref) => !liveIds.has(ref.gameId))].map(
        (ref) => ({ ...ref, recordingFailures: failures.get(ref.gameId) ?? 0 }),
    )
    const stillFollowed = await Promise.all(
        following.map((game) => followGame(store, game, liveIds.has(game.gameId), windows.get(game.gameId), deps)),
    )
    await writeJson(
        store,
        ESPORTS_KEYS.eventGames,
        stillFollowed.filter((game) => game !== null),
        EVENTS_TTL_S,
    )
}
