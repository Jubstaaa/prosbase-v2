import type {
    FeedResult,
    RawEventDetailsResponse,
    RawGame,
    RawLeaguesResponse,
    RawScheduleEvent,
    RawScheduleResponse,
    RawWindow,
} from '@prosbase/lolesports'
import type { EsportsEvent, EsportsSchedule } from '@prosbase/shared/esports'

import { ESPORTS_KEYS } from '@prosbase/lolesports'
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    mock,
    spyOn,
    test,
} from 'bun:test'

import type { ScheduleDeps } from './esports-schedule.ts'

import { createLogger } from '../runtime/logger.ts'
import { pollSchedule, SCHEDULE_LOOP } from './esports-schedule.ts'

const log = createLogger(SCHEDULE_LOOP)
const NOW = Date.parse('2026-11-21T12:00:00Z')
const HOUR = 60 * 60_000

beforeEach(() => {
    for (const level of ['debug', 'info', 'warn'] as const)
        spyOn(log, level).mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

function memoryStore() {
    const entries = new Map<string, { ttl: number; value: string }>()
    return {
        entries,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        read: (key: string): unknown => {
            const entry = entries.get(key)
            return entry ? (JSON.parse(entry.value) as unknown) : undefined
        },
        set: (
            key: string,
            value: string,
            _mode: 'EX',
            ttl: number,
            condition?: 'NX'
        ) => {
            if (condition === 'NX' && entries.has(key))
                return Promise.resolve(null)
            entries.set(key, { ttl, value })
            return Promise.resolve('OK' as const)
        },
        ttlOf: (key: string) => entries.get(key)?.ttl,
    }
}

const ok = <T>(data: T): FeedResult<T> => ({ data, status: 'ok' })
const failed = (reason: string): FeedResult<never> => ({
    reason,
    status: 'error',
})

function details(games: RawGame[]): RawEventDetailsResponse {
    return {
        data: {
            event: {
                match: {
                    games,
                    teams: [
                        { code: 'T1', id: 'blue-id' },
                        { code: 'GEN', id: 'red-id' },
                    ],
                },
            },
        },
    }
}

function page(events: RawScheduleEvent[], newer?: string): RawScheduleResponse {
    return { data: { schedule: { events, pages: { newer } } } }
}

function scheduleEvent(
    matchId: string,
    state: string,
    startMs: number
): RawScheduleEvent {
    return {
        league: { name: 'Worlds', slug: 'worlds' },
        match: {
            id: matchId,
            teams: [
                { code: 'T1', name: 'T1' },
                { code: 'GEN', name: 'Gen.G' },
            ],
        },
        startTime: new Date(startMs).toISOString(),
        state,
        streams: [],
        type: 'match',
    }
}

const window = (gameState: string): RawWindow => ({
    frames: [{ gameState, rfc460Timestamp: new Date(NOW).toISOString() }],
})

interface Feed {
    details?: Record<string, RawGame[]>
    detailsFailing?: Record<string, Error | FeedResult<never>>
    firstWindows?: Record<string, FeedResult<RawWindow>>
    latestWindows?: Record<string, FeedResult<RawWindow>>
    leagues?: FeedResult<RawLeaguesResponse>
    live?: FeedResult<RawScheduleResponse>
    pages?: Record<string, FeedResult<RawScheduleResponse>>
}

function setup({
    details: games = {},
    detailsFailing = {},
    firstWindows = {},
    latestWindows = {},
    leagues = ok({ data: { leagues: [] } }),
    live = ok(page([])),
    pages = {},
}: Feed = {}) {
    const store = memoryStore()
    const detailCalls: string[] = []
    const announced: EsportsEvent[][] = []
    const deps: ScheduleDeps = {
        announceLiveMatches: (_markers, events) => {
            announced.push(events)
            return Promise.resolve()
        },
        fetchEventDetails: matchId => {
            detailCalls.push(matchId)
            const failure = detailsFailing[matchId]
            if (failure instanceof Error) return Promise.reject(failure)
            if (failure) return Promise.resolve(failure)
            return Promise.resolve(ok(details(games[matchId] ?? [])))
        },
        fetchLatestWindow: gameId =>
            Promise.resolve(latestWindows[gameId] ?? { status: 'empty' }),
        fetchLeagues: () => Promise.resolve(leagues),
        fetchLive: () => Promise.resolve(live),
        fetchSchedule: (_leagueIds, token) =>
            Promise.resolve(pages[token ?? 'first'] ?? ok(page([]))),
        fetchWindow: gameId =>
            Promise.resolve(firstWindows[gameId] ?? { status: 'empty' }),
        now: () => NOW,
    }
    const run = () => pollSchedule(store, deps)
    const schedule = () =>
        store.read(ESPORTS_KEYS.schedule) as EsportsSchedule | undefined
    const liveGames = () =>
        store.read(ESPORTS_KEYS.liveGames) as undefined | unknown[]
    return { announced, detailCalls, liveGames, run, schedule, store }
}

describe('pollSchedule', () => {
    test('publishes the schedule and its running games, and announces the live matches', async () => {
        const { announced, liveGames, run, schedule, store } = setup({
            details: {
                running: [{ id: 'g1', number: 1, state: 'inProgress' }],
            },
            live: ok(
                page([scheduleEvent('running', 'inProgress', NOW - HOUR)])
            ),
            pages: {
                first: ok(
                    page([scheduleEvent('later', 'unstarted', NOW + HOUR)])
                ),
            },
        })

        await run()

        expect(schedule()?.live.map(event => event.matchId)).toEqual([
            'running',
        ])
        expect(schedule()?.upcoming.map(event => event.matchId)).toEqual([
            'later',
        ])
        expect(liveGames()).toEqual([
            {
                gameId: 'g1',
                matchId: 'running',
                teamCodes: { 'blue-id': 'T1', 'red-id': 'GEN' },
            },
        ])
        expect(
            announced.map(events => events.map(event => event.matchId))
        ).toEqual([['running']])

        expect(store.ttlOf(ESPORTS_KEYS.schedule)).toBe(60 * 60)
        expect(store.ttlOf(ESPORTS_KEYS.liveGames)).toBe(5 * 60)
    })

    test('reads the newer schedule page, where most upcoming matches are', async () => {
        const { run, schedule } = setup({
            pages: {
                'first': ok(
                    page(
                        [scheduleEvent('soon', 'unstarted', NOW + HOUR)],
                        'newer-token'
                    )
                ),
                'newer-token': ok(
                    page([
                        scheduleEvent(
                            'next-week',
                            'unstarted',
                            NOW + 7 * 24 * HOUR
                        ),
                    ])
                ),
            },
        })

        await run()

        expect(schedule()?.upcoming.map(event => event.matchId)).toEqual([
            'soon',
            'next-week',
        ])
    })

    test.each([
        ['the first page fails', { pages: { first: failed('503') } }],
        ['getLive fails', { live: failed('503') }],
        [
            'the newer page fails',
            {
                pages: {
                    'first': ok(page([], 'newer-token')),
                    'newer-token': failed('timeout'),
                },
            },
        ],
    ] satisfies [string, Feed][])(
        'keeps the last good data when %s',
        async (_case, feed) => {
            const { announced, run, store } = setup(feed)

            await run()

            expect(store.entries.size).toBe(0)
            expect(announced).toHaveLength(0)
            expect(log.warn).toHaveBeenCalledTimes(1)
        }
    )

    test('promotes a started match whose game is running in the feed to live', async () => {
        const { liveGames, run, schedule } = setup({
            details: {
                late: [
                    { id: 'g2', number: 2, state: 'unstarted' },
                    { id: 'g1', number: 1, state: 'unstarted' },
                ],
            },
            latestWindows: {
                g1: ok(window('in_game')),
                g2: ok(window('in_game')),
            },
            pages: {
                first: ok(
                    page([
                        scheduleEvent('late', 'unstarted', NOW - 10 * 60_000),
                    ])
                ),
            },
        })

        await run()

        expect(
            schedule()?.live.map(event => ({
                id: event.matchId,
                state: event.state,
            }))
        ).toEqual([{ id: 'late', state: 'inProgress' }])
        expect(schedule()?.upcoming).toEqual([])

        expect(liveGames()).toEqual([
            expect.objectContaining({ gameId: 'g1', matchId: 'late' }),
        ])
    })

    test('counts a game with live stats switched off as running once its first window answers', async () => {
        const { liveGames, run } = setup({
            details: {
                'no-stats': [{ id: 'g1', number: 1, state: 'unstarted' }],
            },
            firstWindows: { g1: ok(window('in_game')) },
            latestWindows: { g1: { status: 'disabled' } },
            pages: {
                first: ok(
                    page([
                        scheduleEvent(
                            'no-stats',
                            'unstarted',
                            NOW - 10 * 60_000
                        ),
                    ])
                ),
            },
        })

        await run()

        expect(liveGames()).toEqual([expect.objectContaining({ gameId: 'g1' })])
    })

    test('leaves a started match upcoming while its feed shows the game finished or absent', async () => {
        const { liveGames, run, schedule } = setup({
            details: {
                finished: [{ id: 'g1', number: 1, state: 'unstarted' }],
                silent: [{ id: 'g2', number: 1, state: 'unstarted' }],
            },
            latestWindows: { g1: ok(window('finished')) },
            pages: {
                first: ok(
                    page([
                        scheduleEvent(
                            'finished',
                            'unstarted',
                            NOW - 10 * 60_000
                        ),
                        scheduleEvent('silent', 'unstarted', NOW - 5 * 60_000),
                    ])
                ),
            },
        })

        await run()

        expect(schedule()?.upcoming.map(event => event.matchId)).toEqual([
            'finished',
            'silent',
        ])
        expect(liveGames()).toEqual([])
    })

    test('does not check matches that have not started or started over 12 hours ago', async () => {
        const { detailCalls, run } = setup({
            pages: {
                first: ok(
                    page([
                        scheduleEvent('stale', 'unstarted', NOW - 13 * HOUR),
                        scheduleEvent('recent', 'unstarted', NOW - 11 * HOUR),
                        scheduleEvent('future', 'unstarted', NOW + 60_000),
                    ])
                ),
            },
        })

        await run()

        expect(detailCalls).toEqual(['recent'])
    })

    test('publishes a match whose details do not answer without a live game', async () => {
        const { liveGames, run, schedule } = setup({
            details: {
                running: [{ id: 'g1', number: 1, state: 'inProgress' }],
            },
            detailsFailing: { quiet: failed('502') },
            live: ok(
                page([
                    scheduleEvent('quiet', 'inProgress', NOW - HOUR),
                    scheduleEvent('running', 'inProgress', NOW - HOUR),
                ])
            ),
        })

        await run()

        expect(schedule()?.live.map(event => event.matchId)).toEqual([
            'quiet',
            'running',
        ])
        expect(liveGames()).toEqual([
            expect.objectContaining({ gameId: 'g1', matchId: 'running' }),
        ])
    })

    test('builds the schedule without league images when getLeagues fails', async () => {
        const { run, schedule } = setup({
            leagues: failed('503'),
            pages: {
                first: ok(
                    page([scheduleEvent('later', 'unstarted', NOW + HOUR)])
                ),
            },
        })

        await run()

        expect(
            schedule()?.upcoming.map(event => ({
                id: event.matchId,
                image: event.league.image,
            }))
        ).toEqual([{ id: 'later', image: null }])
    })

    test('rejects without writing when a feed call throws', async () => {
        const { run, store } = setup({
            detailsFailing: { running: new Error('socket hang up') },
            live: ok(
                page([scheduleEvent('running', 'inProgress', NOW - HOUR)])
            ),
        })

        await expect(run()).rejects.toThrow('socket hang up')
        expect(store.entries.size).toBe(0)
    })
})
