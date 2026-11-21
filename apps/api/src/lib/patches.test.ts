import { beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { answerByTable, cacheRedis, database, redis } from '../test/setup.ts'
import { getLatestPatch } from './patches.ts'

beforeEach(() => {
    database.reset()
    redis.entries.clear()
    cacheRedis.entries.clear()
})

describe('getLatestPatch', () => {
    // A derived value, so it belongs on the evictable cache Redis, not the noeviction one
    // BullMQ needs.
    test('is read from the database and kept on the cache Redis for ten minutes', async () => {
        const set = spyOn(cacheRedis, 'set')
        answerByTable({ summoners_match_info: () => [{ patch: '16.22' }] })

        expect(await getLatestPatch()).toBe('16.22')
        expect(set).toHaveBeenCalledWith('latest-patch', '16.22', 'EX', 600)
        expect(redis.entries.has('latest-patch')).toBe(false)
        set.mockRestore()

        expect(await getLatestPatch()).toBe('16.22')
        expect(database.queries).toBe(1)
    })

    test('no games yet is null and is not remembered', async () => {
        answerByTable({ summoners_match_info: () => [] })

        expect(await getLatestPatch()).toBeNull()
        expect(cacheRedis.entries.has('latest-patch')).toBe(false)
    })

    test('a Redis outage falls back to the database', async () => {
        const get = spyOn(cacheRedis, 'get').mockRejectedValue(new Error('ECONNREFUSED'))
        const set = spyOn(cacheRedis, 'set').mockRejectedValue(new Error('ECONNREFUSED'))
        answerByTable({ summoners_match_info: () => [{ patch: '16.22' }] })

        expect(await getLatestPatch()).toBe('16.22')
        get.mockRestore()
        set.mockRestore()
    })
})
