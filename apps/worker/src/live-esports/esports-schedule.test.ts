import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { ESPORTS_KEYS } from '@prosbase/lolesports'
import type {
    FeedResult,
    RawEventDetailsResponse,
    RawGame,
    RawLeaguesResponse,
    RawScheduleEvent,
    RawScheduleResponse,
    RawWindow,
} from '@prosbase/lolesports'
import type { EsportsEvent, EsportsSchedule } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { SCHEDULE_LOOP, pollSchedule } from './esports-schedule.ts'
import type { ScheduleDeps } from './esports-schedule.ts'

const log = createLogger(SCHEDULE_LOOP)
const NOW = Date.parse('2026-11-21T12:00:00Z')
const HOUR = 60 * 60_000

beforeEach(() => {
    for (const level of ['debug', 'info', 'warn'] as const) spyOn(log, level).mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

function memoryStore() {
    const entries = new Map<string, { value: string; ttl: number }>()
    return {
        entries,
        read: <T>(key: string) => {
            const entry = entries.get(key)
            return entry ? (JSON.parse(entry.value) as T) : undefined
        },
        ttlOf: (key: string) => entries.get(key)?.ttl,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        set: (key: string, value: string, _mode: 'EX', ttl: number, condition?: 'NX') => {
            if (condition === 'NX' && entries.has(key)) return Promise.resolve(null)
            entries.set(key, { value, ttl })
            return Promise.resolve('OK' as const)
        },
    }
}

const ok = <T>(data: T): FeedResult<T> => ({ status: 'ok', data })
const failed = (reason: string): FeedResult<never> => ({ status: 'error', reason })

function scheduleEvent(matchId: string, state: string, startMs: number): RawScheduleEvent {
    return {
        type: 'match',
        state,
        startTime: new Date(startMs).toISOString(),
        league: { slug: 'worlds', name: 'Worlds' },
        match: {
            id: matchId,
            teams: [
                { name: 'T1', code: 'T1' },
                { name: 'Gen.G', code: 'GEN' },
            ],
        },
        streams: [],
    }
}

function page(events: RawScheduleEvent[], newer?: string): RawScheduleResponse {
    return { data: { schedule: { events, pages: { newer } } } }
}

function details(games: RawGame[]): RawEventDetailsResponse {
    return {
        data: {
            event: {
                match: {
                    teams: [
                        { id: 'blue-id', code: 'T1' },
                        { id: 'red-id', code: 'GEN' },
                    ],
                    games,
                },
            },
        },
    }
}

const window = (gameState: string): RawWindow => ({ frames: [{ rfc460Timestamp: new Date(NOW).toISOString(), gameState }] })

interface Feed {
    pages?: Record<string, FeedResult<RawScheduleResponse>>
    live?: FeedResult<RawScheduleResponse>
    details?: Record<string, RawGame[]>
    latestWindows?: Record<string, FeedResult<RawWindow>>
    firstWindows?: Record<string, FeedResult<RawWindow>>
    leagues?: FeedResult<RawLeaguesResponse>
    detailsFailing?: Record<string, FeedResult<never> | Error>
}

// Pages are keyed by token; the first page has none.
function setup({
    pages = {},
    live = ok(page([])),
    details: games = {},
    latestWindows = {},
    firstWindows = {},
    leagues = ok({ data: { leagues: [] } }),
    detailsFailing = {},
}: Feed = {}) {
    const store = memoryStore()
    const detailCalls: string[] = []
    const announced: EsportsEvent[][] = []
    const deps: ScheduleDeps = {
        fetchSchedule: (_leagueIds, token) => Promise.resolve(pages[token ?? 'first'] ?? ok(page([]))),
        fetchLive: () => Promise.resolve(live),
        fetchLeagues: () => Promise.resolve(leagues),
        fetchEventDetails: (matchId) => {
            detailCalls.push(matchId)
            const failure = detailsFailing[matchId]
            if (failure instanceof Error) return Promise.reject(failure)
            if (failure) return Promise.resolve(failure)
            return Promise.resolve(ok(details(games[matchId] ?? [])))
        },
        fetchLatestWindow: (gameId) => Promise.resolve(latestWindows[gameId] ?? { status: 'empty' }),
        fetchWindow: (gameId) => Promise.resolve(firstWindows[gameId] ?? { status: 'empty' }),
        announceLiveMatches: (_markers, events) => {
            announced.push(events)
            return Promise.resolve()
        },
        now: () => NOW,
    }
    const run = () => pollSchedule(store, deps)
    const schedule = () => store.read<EsportsSchedule>(ESPORTS_KEYS.schedule)
    const liveGames = () => store.read<unknown[]>(ESPORTS_KEYS.liveGames)
    return { store, run, schedule, liveGames, detailCalls, announced }
}

describe('pollSchedule', () => {
    test('publishes the schedule and its running games, and announces the live matches', async () => {
        const { store, run, schedule, liveGames, announced } = setup({
            pages: { first: ok(page([scheduleEvent('later', 'unstarted', NOW + HOUR)])) },
            live: ok(page([scheduleEvent('running', 'inProgress', NOW - HOUR)])),
            details: { running: [{ id: 'g1', number: 1, state: 'inProgress' }] },
        })

        await run()

        expect(schedule()?.live.map((event) => event.matchId)).toEqual(['running'])
        expect(schedule()?.upcoming.map((event) => event.matchId)).toEqual(['later'])
        expect(liveGames()).toEqual([{ gameId: 'g1', matchId: 'running', teamCodes: { 'blue-id': 'T1', 'red-id': 'GEN' } }])
        expect(announced.map((events) => events.map((event) => event.matchId))).toEqual([['running']])
        // Long enough to keep serving the last good data through several failed polls.
        expect(store.ttlOf(ESPORTS_KEYS.schedule)).toBe(60 * 60)
        expect(store.ttlOf(ESPORTS_KEYS.liveGames)).toBe(5 * 60)
    })

    test('reads the newer schedule page, where most upcoming matches are', async () => {
        const { run, schedule } = setup({
            pages: {
                first: ok(page([scheduleEvent('soon', 'unstarted', NOW + HOUR)], 'newer-token')),
                'newer-token': ok(page([scheduleEvent('next-week', 'unstarted', NOW + 7 * 24 * HOUR)])),
            },
        })

        await run()

        expect(schedule()?.upcoming.map((event) => event.matchId)).toEqual(['soon', 'next-week'])
    })

    test.each([
        ['the first page fails', { pages: { first: failed('503') } }],
        ['getLive fails', { live: failed('503') }],
        ['the newer page fails', { pages: { first: ok(page([], 'newer-token')), 'newer-token': failed('timeout') } }],
    ] satisfies [string, Feed][])('keeps the last good data when %s', async (_case, feed) => {
        const { store, run, announced } = setup(feed)

        await run()

        expect(store.entries.size).toBe(0)
        expect(announced).toHaveLength(0)
        expect(log.warn).toHaveBeenCalledTimes(1)
    })

    // Riot's schedule can still call a match "unstarted" well into its first game.
    test('promotes a started match whose game is running in the feed to live', async () => {
        const { run, schedule, liveGames } = setup({
            pages: { first: ok(page([scheduleEvent('late', 'unstarted', NOW - 10 * 60_000)])) },
            details: {
                late: [
                    { id: 'g2', number: 2, state: 'unstarted' },
                    { id: 'g1', number: 1, state: 'unstarted' },
                ],
            },
            latestWindows: { g1: ok(window('in_game')), g2: ok(window('in_game')) },
        })

        await run()

        expect(schedule()?.live.map((event) => ({ id: event.matchId, state: event.state }))).toEqual([{ id: 'late', state: 'inProgress' }])
        expect(schedule()?.upcoming).toEqual([])
        // Only the earliest running game: a series plays one game at a time.
        expect(liveGames()).toEqual([expect.objectContaining({ gameId: 'g1', matchId: 'late' })])
    })

    test('counts a game with live stats switched off as running once its first window answers', async () => {
        const { run, liveGames } = setup({
            pages: { first: ok(page([scheduleEvent('no-stats', 'unstarted', NOW - 10 * 60_000)])) },
            details: { 'no-stats': [{ id: 'g1', number: 1, state: 'unstarted' }] },
            latestWindows: { g1: { status: 'disabled' } },
            firstWindows: { g1: ok(window('in_game')) },
        })

        await run()

        expect(liveGames()).toEqual([expect.objectContaining({ gameId: 'g1' })])
    })

    test('leaves a started match upcoming while its feed shows the game finished or absent', async () => {
        const { run, schedule, liveGames } = setup({
            pages: {
                first: ok(
                    page([
                        scheduleEvent('finished', 'unstarted', NOW - 10 * 60_000),
                        scheduleEvent('silent', 'unstarted', NOW - 5 * 60_000),
                    ]),
                ),
            },
            details: { finished: [{ id: 'g1', number: 1, state: 'unstarted' }], silent: [{ id: 'g2', number: 1, state: 'unstarted' }] },
            latestWindows: { g1: ok(window('finished')) },
        })

        await run()

        expect(schedule()?.upcoming.map((event) => event.matchId)).toEqual(['finished', 'silent'])
        expect(liveGames()).toEqual([])
    })

    test('does not check matches that have not started or started over 12 hours ago', async () => {
        const { run, detailCalls } = setup({
            pages: {
                first: ok(
                    page([
                        scheduleEvent('stale', 'unstarted', NOW - 13 * HOUR),
                        scheduleEvent('recent', 'unstarted', NOW - 11 * HOUR),
                        scheduleEvent('future', 'unstarted', NOW + 60_000),
                    ]),
                ),
            },
        })

        await run()

        expect(detailCalls).toEqual(['recent'])
    })

    test('publishes a match whose details do not answer without a live game', async () => {
        const { run, schedule, liveGames } = setup({
            live: ok(page([scheduleEvent('quiet', 'inProgress', NOW - HOUR), scheduleEvent('running', 'inProgress', NOW - HOUR)])),
            details: { running: [{ id: 'g1', number: 1, state: 'inProgress' }] },
            detailsFailing: { quiet: failed('502') },
        })

        await run()

        expect(schedule()?.live.map((event) => event.matchId)).toEqual(['quiet', 'running'])
        expect(liveGames()).toEqual([expect.objectContaining({ gameId: 'g1', matchId: 'running' })])
    })

    // League images only decorate the schedule, so their absence must not hold it back.
    test('builds the schedule without league images when getLeagues fails', async () => {
        const { run, schedule } = setup({
            pages: { first: ok(page([scheduleEvent('later', 'unstarted', NOW + HOUR)])) },
            leagues: failed('503'),
        })

        await run()

        expect(schedule()?.upcoming.map((event) => ({ id: event.matchId, image: event.league.image }))).toEqual([
            { id: 'later', image: null },
        ])
    })

    // Rejecting lets the guarded loop log the failure; nothing half-built is written.
    test('rejects without writing when a feed call throws', async () => {
        const { store, run } = setup({
            live: ok(page([scheduleEvent('running', 'inProgress', NOW - HOUR)])),
            detailsFailing: { running: new Error('socket hang up') },
        })

        await expect(run()).rejects.toThrow('socket hang up')
        expect(store.entries.size).toBe(0)
    })
})
