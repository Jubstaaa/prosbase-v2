import { afterAll, beforeAll, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test'
import { ESPORTS_KEYS } from '@prosbase/lolesports'
import type { EsportsSchedule } from '@prosbase/shared'
import { UpstreamError } from '../../lib/errors.ts'
import { answerByTable, database, queriedTable, redis, type RecordedQuery } from '../../test/setup.ts'
import { clearEsportsCaches, findEsportsMatch, findEsportsSchedule, getEsportsStandings, getEsportsTimeline } from './esports.service.ts'

// A feed outage is the upstream's failure, answered with a 502, not an unhandled 500.
describe('feed outages', () => {
    test.each([
        ['standings', () => getEsportsStandings('110000000000000000')],
        ['a match', () => findEsportsMatch('110000000000000001')],
    ])('loading %s fails as an upstream error', async (_name, load) => {
        const fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('down', { status: 503 }))
        database.query = () => Promise.resolve([])
        try {
            const failure = await load().catch((error: unknown) => error)
            expect(failure).toBeInstanceOf(UpstreamError)
            // Logged at warn like a Riot outage: it is the feed's, not a fault here.
            expect((failure as UpstreamError).logLevel).toBe('warn')
        } finally {
            fetchSpy.mockRestore()
        }
    })
})

const TEN_MINUTES = 10 * 60_000
const SCHEDULE: EsportsSchedule = { leagues: [], live: [], upcoming: [], recent: [], updatedAt: '2026-01-01T00:00:00Z' }
const TIMELINE = { points: [], complete: true }

// The caches read performance.now(), which only Bun's fake timers move. The fake clock
// starts at 0, which lru-cache takes as "no TTL", so it is moved off zero first.
beforeAll(() => {
    jest.useFakeTimers()
    jest.advanceTimersByTime(1)
})
// Every test starts after the previous test's cached copies have expired.
beforeEach(() => {
    // Another test file in the same run may have filled these caches on the real clock.
    clearEsportsCaches()
    jest.advanceTimersByTime(TEN_MINUTES + 1)
    database.reset()
    redis.entries.clear()
})
afterAll(() => {
    jest.useRealTimers()
})

function countOn(asked: RecordedQuery[], table: string) {
    return asked.filter((query) => queriedTable(query) === table).length
}

describe('entity index', () => {
    let failing = false
    const answer = () => {
        if (failing) throw new Error('statement timeout')
        return []
    }
    const indexAnswers = () => answerByTable({ teams: answer, team_leagues: answer, players: answer })

    beforeEach(async () => {
        failing = false
        await redis.set(ESPORTS_KEYS.schedule, JSON.stringify(SCHEDULE))
    })

    test('is reused for ten minutes, then rebuilt', async () => {
        const asked = indexAnswers()

        await findEsportsSchedule()
        jest.advanceTimersByTime(TEN_MINUTES - 1)
        await findEsportsSchedule()
        expect(countOn(asked, 'teams')).toBe(1)

        jest.advanceTimersByTime(2)
        await findEsportsSchedule()
        expect(countOn(asked, 'teams')).toBe(2)
    })

    test('concurrent requests share one build', async () => {
        const asked = indexAnswers()

        await Promise.all([findEsportsSchedule(), findEsportsSchedule(), findEsportsSchedule()])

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
                if (failing) throw new Error('relation "esports_win_models" does not exist')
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
        jest.advanceTimersByTime(TEN_MINUTES - 1)
        await getEsportsTimeline('g1')
        expect(countOn(asked, 'esports_win_models')).toBe(1)

        jest.advanceTimersByTime(2)
        await getEsportsTimeline('g1')
        expect(countOn(asked, 'esports_win_models')).toBe(2)
    })

    test('concurrent requests share one load', async () => {
        const asked = timelineAnswers()

        await Promise.all([getEsportsTimeline('g1'), getEsportsTimeline('g1')])

        expect(countOn(asked, 'esports_win_models')).toBe(1)
    })

    // Without a model the pages still work, just without win probability, so a failed load
    // is remembered as "no model" for the TTL rather than retried on every request.
    test('a failed load counts as no model until the TTL passes', async () => {
        const asked = timelineAnswers()

        failing = true
        expect(await getEsportsTimeline('g1')).toEqual(TIMELINE)
        failing = false
        await getEsportsTimeline('g1')
        expect(countOn(asked, 'esports_win_models')).toBe(1)
    })
})
