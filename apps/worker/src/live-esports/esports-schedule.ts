import type { JsonStore, LiveGameRef } from '@prosbase/lolesports'
import type { EsportsSchedule } from '@prosbase/shared/esports'

import {
    buildSchedule,
    fetchEventDetails as defaultFetchEventDetails,
    fetchLeagues as defaultFetchLeagues,
    fetchLive as defaultFetchLive,
    fetchSchedule as defaultFetchSchedule,
    ESPORTS_KEYS,
    TRACKED_LEAGUE_IDS,
    writeJson,
} from '@prosbase/lolesports'

import type { AnnouncedMarkers } from './esports-discord.ts'
import type { FeedDeps } from './feed-deps.ts'

import { createLogger } from '../runtime/logger.ts'
import { announceLiveMatches as defaultAnnounceLiveMatches } from './esports-discord.ts'
import { defaultFeedDeps } from './feed-deps.ts'

export const SCHEDULE_LOOP = 'esports-schedule'
const log = createLogger(SCHEDULE_LOOP)

const STARTED_LOOKBACK_MS = 12 * 60 * 60_000

const SCHEDULE_TTL_S = 60 * 60
const LIVE_GAMES_TTL_S = 5 * 60

export interface ScheduleDeps extends FeedDeps {
    announceLiveMatches: (
        markers: AnnouncedMarkers,
        live: EsportsSchedule['live']
    ) => Promise<void>
    fetchEventDetails: typeof defaultFetchEventDetails
    fetchLeagues: typeof defaultFetchLeagues
    fetchLive: typeof defaultFetchLive
    fetchSchedule: typeof defaultFetchSchedule
}

const defaultDeps: ScheduleDeps = {
    ...defaultFeedDeps,
    announceLiveMatches: (markers, live) =>
        defaultAnnounceLiveMatches(markers, live),
    fetchEventDetails: defaultFetchEventDetails,
    fetchLeagues: defaultFetchLeagues,
    fetchLive: defaultFetchLive,
    fetchSchedule: defaultFetchSchedule,
}

export async function pollSchedule(
    store: AnnouncedMarkers & JsonStore,
    overrides: Partial<ScheduleDeps> = {}
) {
    const deps = { ...defaultDeps, ...overrides }
    const [first, live] = await Promise.all([
        deps.fetchSchedule(TRACKED_LEAGUE_IDS),
        deps.fetchLive(),
    ])
    if (first.status !== 'ok' || live.status !== 'ok') {
        log.warn(
            `Schedule ${reason(first)}, live ${reason(live)}; keeping last good data`
        )
        return
    }

    const newerToken = first.data.data?.schedule?.pages?.newer
    const newer = newerToken
        ? await deps.fetchSchedule(TRACKED_LEAGUE_IDS, newerToken)
        : null
    if (newer && newer.status !== 'ok') {
        log.warn(`Newer page ${reason(newer)}; keeping last good data`)
        return
    }

    const leagueList = await deps.fetchLeagues()
    const built = buildSchedule(
        [first.data, newer?.status === 'ok' ? newer.data : null, live.data],
        new Date(deps.now()),
        leagueList.status === 'ok' ? (leagueList.data.data?.leagues ?? []) : []
    )
    const liveGames = await findLiveGames(built, deps)
    const schedule = withFeedLive(built, liveGames)
    await writeJson(store, ESPORTS_KEYS.schedule, schedule, SCHEDULE_TTL_S)
    await writeJson(store, ESPORTS_KEYS.liveGames, liveGames, LIVE_GAMES_TTL_S)

    await deps.announceLiveMatches(store, schedule.live)

    log.debug(
        `${schedule.live.length} live, ${schedule.upcoming.length} upcoming, ${schedule.recent.length} recent, ${liveGames.length} live games`
    )
}

async function findLiveGames(
    schedule: EsportsSchedule,
    deps: ScheduleDeps
): Promise<LiveGameRef[]> {
    const now = deps.now()
    const started = schedule.upcoming.filter(event => {
        const startMs = new Date(event.startTime).getTime()
        return startMs <= now && now - startMs < STARTED_LOOKBACK_MS
    })
    const refs = await Promise.all(
        [...schedule.live, ...started].map(async event => {
            const details = await deps.fetchEventDetails(event.matchId)
            if (details.status !== 'ok') return []
            const match = details.data.data?.event?.match
            const teamCodes = Object.fromEntries(
                (match?.teams ?? []).flatMap(team =>
                    team.id && team.code ? [[team.id, team.code] as const] : []
                )
            )
            const games = (match?.games ?? [])
                .flatMap(game => (game.id ? [{ ...game, id: game.id }] : []))
                .sort((a, b) => (a.number ?? 0) - (b.number ?? 0))
            const running = games.filter(game => game.state === 'inProgress')
            if (running.length === 0) {
                for (const game of games.filter(
                    candidate => candidate.state === 'unstarted'
                )) {
                    if (await isRunningInFeed(game.id, deps)) {
                        running.push(game)
                        break
                    }
                }
            }
            return running.map(game => ({
                gameId: game.id,
                matchId: event.matchId,
                teamCodes,
            }))
        })
    )
    return refs.flat()
}

async function isRunningInFeed(
    gameId: string,
    { fetchLatestWindow, fetchWindow }: ScheduleDeps
) {
    const window = await fetchLatestWindow(gameId)
    if (window.status === 'disabled')
        return (await fetchWindow(gameId)).status === 'ok'
    const last = window.status === 'ok' ? window.data.frames?.at(-1) : undefined
    return !!last && last.gameState !== 'finished'
}

function reason(result: { reason?: string; status: string }) {
    return result.reason ?? result.status
}

function withFeedLive(
    schedule: EsportsSchedule,
    liveGames: LiveGameRef[]
): EsportsSchedule {
    const liveIds = new Set(liveGames.map(ref => ref.matchId))
    const promoted = schedule.upcoming
        .filter(event => liveIds.has(event.matchId))
        .map(event => ({ ...event, state: 'inProgress' as const }))
    if (promoted.length === 0) return schedule
    return {
        ...schedule,
        live: [...schedule.live, ...promoted].sort((a, b) =>
            a.startTime.localeCompare(b.startTime)
        ),
        upcoming: schedule.upcoming.filter(
            event => !liveIds.has(event.matchId)
        ),
    }
}
