import { beforeEach, describe, expect, test } from 'bun:test'
import { cacheRedis, database, redis } from '../../test/setup.ts'
import { getLeaderboard } from './leaderboard.service.ts'

const NO_FILTERS = { regionCodes: [], roles: [], leagueIds: [], countryCodes: [], teamIds: [], women: false }

const snapshotKeys = (client: typeof redis) => [...client.entries.keys()].filter((key) => key.startsWith('lbsnap:'))

beforeEach(() => {
    redis.entries.clear()
    cacheRedis.entries.clear()
    database.reset()
    database.query = () => Promise.resolve([])
})

describe('leaderboard snapshots', () => {
    // Regression: per-request snapshots went to the noeviction Redis that BullMQ depends
    // on, so a crawl of the filter UI could fill it and stall every worker.
    test('are written to the evictable cache Redis only', async () => {
        await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 0 })

        expect(snapshotKeys(cacheRedis)).toHaveLength(2)
        expect(snapshotKeys(redis)).toEqual([])
    })

    test('are reused for the next page instead of ranking again', async () => {
        const first = await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 0 })
        database.queries = 0

        const second = await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 50, version: first.version })

        expect(second.version).toBe(first.version)
        // Only the freshness lookup; the ranking query did not run again.
        expect(database.queries).toBe(1)
    })

    test('a pinned version whose snapshot is gone falls back to a fresh ranking', async () => {
        const result = await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 0, version: '1' })

        expect(result.version).not.toBe('1')
        expect(result.data).toEqual([])
    })

    // Every distinct search string would otherwise mint its own pair of keys.
    test('are not written for free-text searches', async () => {
        await getLeaderboard({ ...NO_FILTERS, search: 'faker', limit: 50, offset: 0 })

        expect(snapshotKeys(cacheRedis)).toEqual([])
        expect(snapshotKeys(redis)).toEqual([])
    })
})
