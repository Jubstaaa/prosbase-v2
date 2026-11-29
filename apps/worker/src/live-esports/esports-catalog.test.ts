import type { FeedResult, RawTournamentsResponse } from '@prosbase/lolesports'
import type { EsportsLeagueTournaments } from '@prosbase/shared/esports'

import { ESPORTS_KEYS, TRACKED_LEAGUES } from '@prosbase/lolesports'
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    mock,
    spyOn,
    test,
} from 'bun:test'

import { createLogger } from '../runtime/logger.ts'
import { CATALOG_LOOP, pollCatalog } from './esports-catalog.ts'

const log = createLogger(CATALOG_LOOP)

beforeEach(() => {
    for (const level of ['info', 'warn'] as const)
        spyOn(log, level).mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

function memoryStore() {
    const entries = new Map<string, { ttl: number; value: string }>()
    return {
        entries,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        set: (key: string, value: string, _mode: 'EX', ttl: number) => {
            entries.set(key, { ttl, value })
            return Promise.resolve('OK')
        },
    }
}

const tournaments: RawTournamentsResponse = {
    data: {
        leagues: [
            {
                tournaments: [
                    {
                        endDate: '2026-11-01',
                        id: 't1',
                        slug: 'worlds_2026',
                        startDate: '2026-09-01',
                    },
                ],
            },
        ],
    },
}

function catalogFeed(answering: number) {
    const answered = new Set(
        TRACKED_LEAGUES.slice(0, answering).map(league => league.id)
    )
    return (leagueId: string): Promise<FeedResult<RawTournamentsResponse>> =>
        Promise.resolve(
            answered.has(leagueId)
                ? { data: tournaments, status: 'ok' }
                : { reason: '503', status: 'error' }
        )
}

describe('pollCatalog', () => {
    test('publishes the tournaments of every league that answered', async () => {
        const store = memoryStore()
        const answering = Math.ceil(TRACKED_LEAGUES.length / 2)

        await pollCatalog(store, { fetchTournaments: catalogFeed(answering) })

        const entry = store.entries.get(ESPORTS_KEYS.catalog)
        const catalog = JSON.parse(
            entry?.value ?? '[]'
        ) as EsportsLeagueTournaments[]
        expect(catalog.map(league => league.league.slug)).toEqual(
            TRACKED_LEAGUES.slice(0, answering).map(league => league.slug)
        )
        expect(entry?.ttl).toBe(7 * 24 * 60 * 60)
    })

    test('keeps the last good catalog when fewer than half the leagues answer', async () => {
        const store = memoryStore()

        await pollCatalog(store, {
            fetchTournaments: catalogFeed(
                Math.ceil(TRACKED_LEAGUES.length / 2) - 1
            ),
        })

        expect(store.entries.size).toBe(0)
        expect(log.warn).toHaveBeenCalledTimes(1)
    })
})
