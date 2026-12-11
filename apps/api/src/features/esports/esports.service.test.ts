import type { EsportsSchedule } from '@prosbase/shared/esports'

import { ESPORTS_KEYS } from '@prosbase/lolesports'
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    test,
    vi,
} from 'vitest'

import { UpstreamError } from '@/lib/errors.ts'
import {
    answerByTable,
    database,
    queriedTable,
    type RecordedQuery,
    redis,
} from '@/test/setup.ts'

import {
    clearEsportsCaches,
    findEsportsMatch,
    findEsportsSchedule,
    getEsportsStandings,
    getEsportsTimeline,
} from './esports.service.ts'

describe('feed outages', () => {
    test.each([
        ['standings', () => getEsportsStandings('110000000000000000')],
        ['a match', () => findEsportsMatch('110000000000000001')],
    ])('loading %s fails as an upstream error', async (_name, load) => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(new Response('down', { status: 503 }))
        database.query = () => Promise.resolve([])
        try {
            const failure = await load().catch((error: unknown) => error)
            expect(failure).toBeInstanceOf(UpstreamError)

            expect((failure as UpstreamError).logLevel).toBe('warn')
        } finally {
            fetchSpy.mockRestore()
        }
    })
})

const TEN_MINUTES = 10 * 60_000
const SCHEDULE: EsportsSchedule = {
    leagues: [],
    live: [],
    recent: [],
    upcoming: [],
    updatedAt: '2026-01-01T00:00:00Z',
}
const TIMELINE = { complete: true, points: [] }

beforeAll(() => {
    vi.spyOn(performance, 'now').mockImplementation(() => Date.now())
    vi.useFakeTimers()
    vi.advanceTimersByTime(1)
})

beforeEach(() => {
    clearEsportsCaches()
    vi.advanceTimersByTime(TEN_MINUTES + 1)
    database.reset()
    redis.entries.clear()
})
afterAll(() => {
    vi.useRealTimers()
})

function countOn(asked: RecordedQuery[], table: string) {
    return asked.filter(query => queriedTable(query) === table).length
}

describe('entity index', () => {
    let failing = false
    const answer = () => {
        if (failing) throw new Error('statement timeout')
        return []
    }
    const indexAnswers = () =>
        answerByTable({ players: answer, team_leagues: answer, teams: answer })

    beforeEach(async () => {
        failing = false
        await redis.set(ESPORTS_KEYS.schedule, JSON.stringify(SCHEDULE))
    })

    test('is reused for ten minutes, then rebuilt', async () => {
        const asked = indexAnswers()

        await findEsportsSchedule()
        vi.advanceTimersByTime(TEN_MINUTES - 1)
        await findEsportsSchedule()
        expect(countOn(asked, 'teams')).toBe(1)

        vi.advanceTimersByTime(2)
        await findEsportsSchedule()
        expect(countOn(asked, 'teams')).toBe(2)
    })

    test('concurrent requests share one build', async () => {
        const asked = indexAnswers()

        await Promise.all([
            findEsportsSchedule(),
            findEsportsSchedule(),
            findEsportsSchedule(),
        ])

        expect(countOn(asked, 'teams')).toBe(1)
    })

    test('a failed build is not kept, so the next request retries it', async () => {
        const asked = indexAnswers()

        failing = true
        await expect(findEsportsSchedule()).rejects.toThrow('statement timeout')
        failing = false
        expect(await findEsportsSchedule()).toEqual(SCHEDULE)
        expect(countOn(asked, 'teams')).toBe(2)
    })
})

describe('win model', () => {
    let failing = false
    const timelineAnswers = () =>
        answerByTable({
            esports_game_frames: () => [],
            esports_win_models: () => {
                if (failing)
                    throw new Error(
                        'relation "esports_win_models" does not exist'
                    )
                return []
            },
        })

    beforeEach(async () => {
        failing = false
        await redis.set(ESPORTS_KEYS.timeline('g1'), JSON.stringify(TIMELINE))
    })

    test('is reused for ten minutes, then reloaded', async () => {
        const asked = timelineAnswers()

        expect(await getEsportsTimeline('g1')).toEqual(TIMELINE)
        vi.advanceTimersByTime(TEN_MINUTES - 1)
        await getEsportsTimeline('g1')
        expect(countOn(asked, 'esports_win_models')).toBe(1)

        vi.advanceTimersByTime(2)
        await getEsportsTimeline('g1')
        expect(countOn(asked, 'esports_win_models')).toBe(2)
    })

    test('concurrent requests share one load', async () => {
        const asked = timelineAnswers()

        await Promise.all([getEsportsTimeline('g1'), getEsportsTimeline('g1')])

        expect(countOn(asked, 'esports_win_models')).toBe(1)
    })

    test('a failed load counts as no model until the TTL passes', async () => {
        const asked = timelineAnswers()

        failing = true
        expect(await getEsportsTimeline('g1')).toEqual(TIMELINE)
        failing = false
        await getEsportsTimeline('g1')
        expect(countOn(asked, 'esports_win_models')).toBe(1)
    })
})
