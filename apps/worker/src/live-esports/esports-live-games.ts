import type { JsonStore, LiveGameRef, RawWindow } from '@prosbase/lolesports'

import {
    advanceGameEvents,
    loadGameSnapshot as defaultLoadGameSnapshot,
    ESPORTS_KEYS,
    gameEventCursorSchema,
    isSettledFrame,
    liveGameRefSchema,
    readValidJson,
    startGameEvents,
    writeJson,
} from '@prosbase/lolesports'
import { z } from 'zod'

import type { FeedDeps } from './feed-deps.ts'

import { createLogger } from '../runtime/logger.ts'
import { defaultFeedDeps } from './feed-deps.ts'
import { appendGameEvents } from './recorded-events.ts'

export const LIVE_GAMES_LOOP = 'esports-live'
const log = createLogger(LIVE_GAMES_LOOP)

const LIVE_SNAPSHOT_TTL_S = 3 * 60
const EVENTS_TTL_S = 14 * 24 * 60 * 60

const MAX_RECORDING_FAILURES = 90

const liveGameRefs = z.array(liveGameRefSchema)

const followedGames = z.array(
    liveGameRefSchema.extend({
        recordingFailures: z.number().int().nonnegative().optional(),
    })
)
export interface LiveGamesDeps extends FeedDeps {
    loadGameSnapshot: (
        gameId: string,
        teamCodes: Map<string, string>
    ) => ReturnType<typeof defaultLoadGameSnapshot>
}

type FollowedGame = LiveGameRef & { recordingFailures: number }

const defaultDeps: LiveGamesDeps = {
    ...defaultFeedDeps,
    loadGameSnapshot: (gameId, teamCodes) =>
        defaultLoadGameSnapshot(gameId, teamCodes),
}

export async function pollLiveGames(
    store: JsonStore,
    overrides: Partial<LiveGamesDeps> = {}
) {
    const deps = { ...defaultDeps, ...overrides }
    const [liveGames, eventGames] = await Promise.all([
        readValidJson(store, ESPORTS_KEYS.liveGames, liveGameRefs),
        readValidJson(store, ESPORTS_KEYS.eventGames, followedGames),
    ])
    const liveIds = new Set((liveGames ?? []).map(ref => ref.gameId))
    const windows = new Map<string, RawWindow>()

    await Promise.all(
        (liveGames ?? []).map(async ref => {
            const result = await deps.loadGameSnapshot(
                ref.gameId,
                new Map(Object.entries(ref.teamCodes))
            )
            if (result.status === 'ok') {
                await writeJson(
                    store,
                    ESPORTS_KEYS.liveSnapshot(ref.gameId),
                    result.snapshot,
                    LIVE_SNAPSHOT_TTL_S
                )
                if (result.window) windows.set(ref.gameId, result.window)
            } else if (result.status === 'error') {
                log.warn(
                    { gameId: ref.gameId },
                    `Game ${ref.gameId}: ${result.reason}`
                )
            }
        })
    )

    const failures = new Map(
        (eventGames ?? []).map(game => [
            game.gameId,
            game.recordingFailures ?? 0,
        ])
    )
    const following: FollowedGame[] = [
        ...(liveGames ?? []),
        ...(eventGames ?? []).filter(ref => !liveIds.has(ref.gameId)),
    ].map(ref => ({ ...ref, recordingFailures: failures.get(ref.gameId) ?? 0 }))
    const stillFollowed = await Promise.all(
        following.map(game =>
            followGame({
                deps,
                game,
                isLive: liveIds.has(game.gameId),
                store,
                window: windows.get(game.gameId),
            })
        )
    )
    await writeJson(
        store,
        ESPORTS_KEYS.eventGames,
        stillFollowed.filter(game => game !== null),
        EVENTS_TTL_S
    )
}

async function followGame({
    deps,
    game,
    isLive,
    store,
    window,
}: {
    deps: LiveGamesDeps
    game: FollowedGame
    isLive: boolean
    store: JsonStore
    window: RawWindow | undefined
}) {
    const givenUp = { ...game, recordingFailures: MAX_RECORDING_FAILURES }
    if (game.recordingFailures >= MAX_RECORDING_FAILURES)
        return isLive ? givenUp : null
    try {
        const open = await recordGameEvents(store, game, window, deps)
        return open ? { ...game, recordingFailures: 0 } : null
    } catch (err) {
        const recordingFailures = game.recordingFailures + 1
        if (recordingFailures >= MAX_RECORDING_FAILURES) {
            log.warn(
                { failures: recordingFailures, gameId: game.gameId },
                `Giving up on events for game ${game.gameId} after ${recordingFailures} failed polls`
            )
            return isLive ? givenUp : null
        }
        log.warn(
            { err, gameId: game.gameId },
            `Recording events for game ${game.gameId} failed`
        )
        return { ...game, recordingFailures }
    }
}

async function recordGameEvents(
    store: JsonStore,
    ref: LiveGameRef,
    window: RawWindow | undefined,
    deps: LiveGamesDeps
) {
    const latest =
        window ??
        (await deps
            .fetchLatestWindow(ref.gameId)
            .then(res => (res.status === 'ok' ? res.data : undefined)))
    const cursorKey = ESPORTS_KEYS.eventCursor(ref.gameId)
    let cursor = await readValidJson(store, cursorKey, gameEventCursorSchema)
    if (!cursor) {
        const first = await deps.fetchWindow(ref.gameId)
        const startedAt =
            first.status === 'ok'
                ? first.data.frames?.[0]?.rfc460Timestamp
                : undefined
        const baseline = latest?.frames?.[0]

        if (!startedAt || !baseline) return false
        cursor = startGameEvents(startedAt, baseline)
    }

    if (latest) {
        const result = advanceGameEvents(
            cursor,
            latest,
            new Map(Object.entries(ref.teamCodes))
        )
        cursor = result.cursor

        if (
            result.events.length > 0 &&
            !(await appendGameEvents(
                store,
                ref.gameId,
                result.events,
                EVENTS_TTL_S
            ))
        )
            return true
    }
    await writeJson(store, cursorKey, cursor, EVENTS_TTL_S)
    return !isSettledFrame(cursor.frameState, cursor.frameAt, deps.now())
}
