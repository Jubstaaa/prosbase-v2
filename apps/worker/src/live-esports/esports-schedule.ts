import {
    ESPORTS_KEYS,
    TRACKED_LEAGUE_IDS,
    buildSchedule,
    fetchEventDetails as defaultFetchEventDetails,
    fetchLatestWindow as defaultFetchLatestWindow,
    fetchLeagues as defaultFetchLeagues,
    fetchLive as defaultFetchLive,
    fetchSchedule as defaultFetchSchedule,
    fetchWindow as defaultFetchWindow,
    writeJson,
} from '@prosbase/lolesports'
import type { JsonStore, LiveGameRef } from '@prosbase/lolesports'
import type { EsportsSchedule } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { announceLiveMatches as defaultAnnounceLiveMatches } from './esports-discord.ts'
import type { AnnouncedMarkers } from './esports-discord.ts'

// Named like the loop that runs it, so the loop's failures and these lines share a module.
const log = createLogger('esports-schedule')

const STARTED_LOOKBACK_MS = 12 * 60 * 60_000
// TTLs outlive several missed runs on purpose: a failed poll keeps serving the last good
// data instead of overwriting it with nothing, and only a long outage lets it expire.
const SCHEDULE_TTL_S = 60 * 60
const LIVE_GAMES_TTL_S = 5 * 60

export type ScheduleStore = JsonStore & AnnouncedMarkers

export interface ScheduleDeps {
    fetchSchedule: typeof defaultFetchSchedule
    fetchLive: typeof defaultFetchLive
    fetchLeagues: typeof defaultFetchLeagues
    fetchEventDetails: typeof defaultFetchEventDetails
    fetchLatestWindow: (gameId: string) => ReturnType<typeof defaultFetchLatestWindow>
    fetchWindow: (gameId: string) => ReturnType<typeof defaultFetchWindow>
    announceLiveMatches: (markers: AnnouncedMarkers, live: EsportsSchedule['live']) => Promise<void>
    now: () => number
}

const defaultDeps: ScheduleDeps = {
    fetchSchedule: defaultFetchSchedule,
    fetchLive: defaultFetchLive,
    fetchLeagues: defaultFetchLeagues,
    fetchEventDetails: defaultFetchEventDetails,
    fetchLatestWindow: (gameId) => defaultFetchLatestWindow(gameId),
    fetchWindow: (gameId) => defaultFetchWindow(gameId),
    announceLiveMatches: (markers, live) => defaultAnnounceLiveMatches(markers, live),
    now: () => Date.now(),
}

function reason(result: { status: string; reason?: string }) {
    return result.reason ?? result.status
}

// Whether the feed already carries a game that is still running. With stats switched off
// only the game's first window answers, which is enough to know it has begun.
async function isRunningInFeed(gameId: string, { fetchLatestWindow, fetchWindow }: ScheduleDeps) {
    const window = await fetchLatestWindow(gameId)
    if (window.status === 'disabled') return (await fetchWindow(gameId)).status === 'ok'
    const last = window.status === 'ok' ? window.data.frames?.at(-1) : undefined
    return !!last && last.gameState !== 'finished'
}

// Riot's schedule can call a match "unstarted" well into its first game, so a match past
// its start time has its unplayed games checked against the feed directly.
async function findLiveGames(schedule: EsportsSchedule, deps: ScheduleDeps): Promise<LiveGameRef[]> {
    const now = deps.now()
    const started = schedule.upcoming.filter((event) => {
        const startMs = new Date(event.startTime).getTime()
        return startMs <= now && now - startMs < STARTED_LOOKBACK_MS
    })
    const refs = await Promise.all(
        [...schedule.live, ...started].map(async (event) => {
            const details = await deps.fetchEventDetails(event.matchId)
            if (details.status !== 'ok') return []
            const match = details.data.data?.event?.match
            const teamCodes = Object.fromEntries(
                (match?.teams ?? []).filter((team) => team.id && team.code).map((team) => [team.id!, team.code!]),
            )
            const games = [...(match?.games ?? [])].filter((game) => game.id).sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
            const running = games.filter((game) => game.state === 'inProgress')
            if (running.length === 0) {
                for (const game of games.filter((candidate) => candidate.state === 'unstarted')) {
                    if (await isRunningInFeed(game.id!, deps)) {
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

// Every source has to answer: a missing newer page would drop most upcoming matches and a
// missing getLive would drop running ones, so a partial poll keeps the last good data.
export async function pollSchedule(store: ScheduleStore, overrides: Partial<ScheduleDeps> = {}) {
    const deps = { ...defaultDeps, ...overrides }
    const [first, live] = await Promise.all([deps.fetchSchedule(TRACKED_LEAGUE_IDS), deps.fetchLive()])
    if (first.status !== 'ok' || live.status !== 'ok') {
        log.warn(`Schedule ${reason(first)}, live ${reason(live)}; keeping last good data`)
        return
    }

    const newerToken = first.data.data?.schedule?.pages?.newer
    const newer = newerToken ? await deps.fetchSchedule(TRACKED_LEAGUE_IDS, newerToken) : null
    if (newer && newer.status !== 'ok') {
        log.warn(`Newer page ${reason(newer)}; keeping last good data`)
        return
    }

    const leagueList = await deps.fetchLeagues()
    const built = buildSchedule(
        [first.data, newer?.status === 'ok' ? newer.data : null, live.data],
        new Date(deps.now()),
        leagueList.status === 'ok' ? (leagueList.data.data?.leagues ?? []) : [],
    )
    const liveGames = await findLiveGames(built, deps)
    const schedule = withFeedLive(built, liveGames)
    await writeJson(store, ESPORTS_KEYS.schedule, schedule, SCHEDULE_TTL_S)
    await writeJson(store, ESPORTS_KEYS.liveGames, liveGames, LIVE_GAMES_TTL_S)

    await deps.announceLiveMatches(store, schedule.live)
    // Every minute, so debug like the other per-run lines.
    log.debug(
        `${schedule.live.length} live, ${schedule.upcoming.length} upcoming, ${schedule.recent.length} recent, ${liveGames.length} live games`,
    )
}
