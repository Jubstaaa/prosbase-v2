// Esports worker: polls the lolesports feeds and publishes normalized data to Redis for
// the API. It runs as its own process so this unofficial, traffic-independent polling
// stays apart from the Riot API workers. Polling needs only Redis; the recorder writes
// finished series to Postgres unless ESPORTS_RECORD is 'false'.
import {
    ESPORTS_KEYS,
    TRACKED_LEAGUES,
    TRACKED_LEAGUE_IDS,
    advanceGameEvents,
    buildSchedule,
    fetchEventDetails,
    fetchLatestWindow,
    fetchLeagues,
    fetchLive,
    fetchSchedule,
    fetchTournaments,
    fetchWindow,
    gameEventCursorSchema,
    isSettledFrame,
    liveGameRefSchema,
    loadGameSnapshot,
    normalizeTournaments,
    readValidJson,
    scheduleSchema,
    startGameEvents,
    writeJson,
} from '@prosbase/lolesports'
import type { EsportsLeagueTournaments, EsportsSchedule } from '@prosbase/shared'
import type { LiveGameRef, RawWindow } from '@prosbase/lolesports'
import { z } from 'zod'
import { announceLiveMatches } from './live-esports/esports-discord.ts'
import { esportsWorkerEnvSchema, parseWorkerEnv } from './runtime/env.ts'
import { recordRecentSeries, retrainWinModel } from './live-esports/esports-recorder.ts'
import { appendGameEvents } from './live-esports/recorded-events.ts'
import { startHeartbeat } from './runtime/heartbeat.ts'
import { createLogger } from './runtime/logger.ts'
import { startGuardedLoop } from './runtime/loop.ts'
import { redis } from './runtime/redis.ts'
import { shutdownOnSignal } from './runtime/shutdown.ts'

// Named like the loops below, so a loop's failures and its own lines share a module.
const scheduleLog = createLogger('esports-schedule')
const liveLog = createLogger('esports-live')
const catalogLog = createLogger('esports-catalog')

const SCHEDULE_INTERVAL_MS = 60_000
const LIVE_INTERVAL_MS = 10_000
const CATALOG_INTERVAL_MS = 6 * 60 * 60_000
const RECORD_INTERVAL_MS = 10 * 60_000
const RETRAIN_CHECK_MS = 24 * 60 * 60_000
const RECORD_GAMES_PER_RUN = 6
const STARTED_LOOKBACK_MS = 12 * 60 * 60_000
// Recording writes to Postgres; review environments read production data and must not.
const { ESPORTS_RECORD: RECORDING_ENABLED } = parseWorkerEnv(esportsWorkerEnvSchema, process.env)

// TTLs outlive several missed runs on purpose: a failed poll keeps serving the last good
// data instead of overwriting it with nothing, and only a long outage lets it expire.
const SCHEDULE_TTL_S = 60 * 60
const LIVE_GAMES_TTL_S = 5 * 60
const LIVE_SNAPSHOT_TTL_S = 3 * 60
const CATALOG_TTL_S = 7 * 24 * 60 * 60
const EVENTS_TTL_S = 14 * 24 * 60 * 60

const liveGameRefs = z.array(liveGameRefSchema)

// Whether the feed already carries a game that is still running. With stats switched off
// only the game's first window answers, which is enough to know it has begun.
async function isRunningInFeed(gameId: string) {
    const window = await fetchLatestWindow(gameId)
    if (window.status === 'disabled') return (await fetchWindow(gameId)).status === 'ok'
    const last = window.status === 'ok' ? window.data.frames?.at(-1) : undefined
    return !!last && last.gameState !== 'finished'
}

// Riot's schedule can call a match "unstarted" well into its first game, so a match past
// its start time has its unplayed games checked against the feed directly.
async function findLiveGames(schedule: EsportsSchedule, now = Date.now()): Promise<LiveGameRef[]> {
    const started = schedule.upcoming.filter((event) => {
        const startMs = new Date(event.startTime).getTime()
        return startMs <= now && now - startMs < STARTED_LOOKBACK_MS
    })
    const refs = await Promise.all(
        [...schedule.live, ...started].map(async (event) => {
            const details = await fetchEventDetails(event.matchId)
            if (details.status !== 'ok') return []
            const match = details.data.data?.event?.match
            const teamCodes = Object.fromEntries(
                (match?.teams ?? []).filter((team) => team.id && team.code).map((team) => [team.id!, team.code!]),
            )
            const games = [...(match?.games ?? [])].filter((game) => game.id).sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
            const running = games.filter((game) => game.state === 'inProgress')
            if (running.length === 0) {
                for (const game of games.filter((candidate) => candidate.state === 'unstarted')) {
                    if (await isRunningInFeed(game.id!)) {
                        running.push(game)
                        break
                    }
                }
            }
            return running.map((game) => ({ gameId: game.id!, matchId: event.matchId, teamCodes }))
        }),
    )
    return refs.flat()
}

// A match whose game the feed shows running is live, whatever the schedule says.
function withFeedLive(schedule: EsportsSchedule, liveGames: LiveGameRef[]): EsportsSchedule {
    const liveIds = new Set(liveGames.map((ref) => ref.matchId))
    const promoted = schedule.upcoming
        .filter((event) => liveIds.has(event.matchId))
        .map((event) => ({ ...event, state: 'inProgress' as const }))
    if (promoted.length === 0) return schedule
    return {
        ...schedule,
        live: [...schedule.live, ...promoted].sort((a, b) => a.startTime.localeCompare(b.startTime)),
        upcoming: schedule.upcoming.filter((event) => !liveIds.has(event.matchId)),
    }
}

function reason(result: { status: string; reason?: string }) {
    return result.reason ?? result.status
}

// Every source has to answer: a missing newer page would drop most upcoming matches and a
// missing getLive would drop running ones, so a partial poll keeps the last good data.
async function pollSchedule() {
    const [first, live] = await Promise.all([fetchSchedule(TRACKED_LEAGUE_IDS), fetchLive()])
    if (first.status !== 'ok' || live.status !== 'ok') {
        scheduleLog.warn(`Schedule ${reason(first)}, live ${reason(live)}; keeping last good data`)
        return
    }

    const newerToken = first.data.data?.schedule?.pages?.newer
    const newer = newerToken ? await fetchSchedule(TRACKED_LEAGUE_IDS, newerToken) : null
    if (newer && newer.status !== 'ok') {
        scheduleLog.warn(`Newer page ${reason(newer)}; keeping last good data`)
        return
    }

    const leagueList = await fetchLeagues()
    const built = buildSchedule(
        [first.data, newer?.status === 'ok' ? newer.data : null, live.data],
        new Date(),
        leagueList.status === 'ok' ? (leagueList.data.data?.leagues ?? []) : [],
    )
    const liveGames = await findLiveGames(built)
    const schedule = withFeedLive(built, liveGames)
    await writeJson(redis, ESPORTS_KEYS.schedule, schedule, SCHEDULE_TTL_S)
    await writeJson(redis, ESPORTS_KEYS.liveGames, liveGames, LIVE_GAMES_TTL_S)

    await announceLiveMatches(redis, schedule.live)
    // Every minute, so debug like the other per-run lines.
    scheduleLog.debug(
        `${schedule.live.length} live, ${schedule.upcoming.length} upcoming, ${schedule.recent.length} recent, ${liveGames.length} live games`,
    )
}

// A game's events are recorded until its feed reaches the last frame, which can be minutes
// after Riot's schedule has already called the game finished.
async function recordGameEvents(ref: LiveGameRef, window: RawWindow | undefined) {
    const latest = window ?? (await fetchLatestWindow(ref.gameId).then((res) => (res.status === 'ok' ? res.data : undefined)))
    const cursorKey = ESPORTS_KEYS.eventCursor(ref.gameId)
    let cursor = await readValidJson(redis, cursorKey, gameEventCursorSchema)
    if (!cursor) {
        const first = await fetchWindow(ref.gameId)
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
        if (result.events.length > 0 && !(await appendGameEvents(redis, ref.gameId, result.events, EVENTS_TTL_S))) return true
    }
    await writeJson(redis, cursorKey, cursor, EVENTS_TTL_S)
    return !isSettledFrame(cursor.frameState, cursor.frameAt)
}

async function pollLiveGames() {
    const [liveGames, eventGames] = await Promise.all([
        readValidJson(redis, ESPORTS_KEYS.liveGames, liveGameRefs),
        readValidJson(redis, ESPORTS_KEYS.eventGames, liveGameRefs),
    ])
    const liveIds = new Set((liveGames ?? []).map((ref) => ref.gameId))
    const windows = new Map<string, RawWindow>()

    await Promise.all(
        (liveGames ?? []).map(async (ref) => {
            const result = await loadGameSnapshot(ref.gameId, new Map(Object.entries(ref.teamCodes)))
            if (result.status === 'ok') {
                await writeJson(redis, ESPORTS_KEYS.liveSnapshot(ref.gameId), result.snapshot, LIVE_SNAPSHOT_TTL_S)
                if (result.window) windows.set(ref.gameId, result.window)
            } else if (result.status === 'error') {
                liveLog.warn({ gameId: ref.gameId }, `Game ${ref.gameId}: ${result.reason}`)
            }
        }),
    )

    const following = [...(liveGames ?? []), ...(eventGames ?? []).filter((ref) => !liveIds.has(ref.gameId))]
    const open = await Promise.all(
        following.map((ref) =>
            recordGameEvents(ref, windows.get(ref.gameId)).catch((err: unknown) => {
                liveLog.warn({ err, gameId: ref.gameId }, `Recording events for game ${ref.gameId} failed`)
                return true
            }),
        ),
    )
    await writeJson(
        redis,
        ESPORTS_KEYS.eventGames,
        following.filter((_, i) => open[i]),
        EVENTS_TTL_S,
    )
}

async function pollCatalog() {
    const results = await Promise.all(
        TRACKED_LEAGUES.map(async (league) => {
            const res = await fetchTournaments(league.id)
            return res.status === 'ok' ? normalizeTournaments(res.data, league.slug) : null
        }),
    )
    const catalog = results.filter((entry): entry is EsportsLeagueTournaments => entry !== null && entry.tournaments.length > 0)
    if (catalog.length < TRACKED_LEAGUES.length / 2) {
        catalogLog.warn(`Only ${catalog.length}/${TRACKED_LEAGUES.length} leagues answered, keeping last good data`)
        return
    }
    await writeJson(redis, ESPORTS_KEYS.catalog, catalog, CATALOG_TTL_S)
    catalogLog.info(`${catalog.length} leagues`)
}

async function recordFinishedGames() {
    const schedule = await readValidJson(redis, ESPORTS_KEYS.schedule, scheduleSchema)
    if (schedule) await recordRecentSeries(schedule.recent, RECORD_GAMES_PER_RUN)
}

const startLoop = (name: string, intervalMs: number, run: () => Promise<void>) =>
    startGuardedLoop({ name: `esports-${name}`, intervalMs, run })

const loops = [
    startLoop('schedule', SCHEDULE_INTERVAL_MS, pollSchedule),
    startLoop('live', LIVE_INTERVAL_MS, pollLiveGames),
    startLoop('catalog', CATALOG_INTERVAL_MS, pollCatalog),
    ...(RECORDING_ENABLED
        ? [startLoop('recorder', RECORD_INTERVAL_MS, recordFinishedGames), startLoop('win-model', RETRAIN_CHECK_MS, retrainWinModel)]
        : []),
]
startHeartbeat({ redis })
createLogger('esports-worker').info('Prosbase esports worker started')

shutdownOnSignal([() => Promise.all(loops.map((loop) => loop.stop())), () => redis.quit()])
