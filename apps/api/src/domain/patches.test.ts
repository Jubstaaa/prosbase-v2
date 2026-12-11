import { beforeEach, describe, expect, test, vi } from 'vitest'

import { answerByTable, cacheRedis, database, redis } from '../test/setup.ts'
import { getLatestPatch, getPatchesWithLastPlayed } from './patches.ts'

beforeEach(() => {
    database.reset()
    redis.entries.clear()
    cacheRedis.entries.clear()
})

describe('getLatestPatch', () => {
    test('is read from the database and kept on the cache Redis for ten minutes', async () => {
        const set = vi.spyOn(cacheRedis, 'set')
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
        const get = vi
            .spyOn(cacheRedis, 'get')
            .mockRejectedValue(new Error('ECONNREFUSED'))
        const set = vi
            .spyOn(cacheRedis, 'set')
            .mockRejectedValue(new Error('ECONNREFUSED'))
        answerByTable({ summoners_match_info: () => [{ patch: '16.22' }] })

        expect(await getLatestPatch()).toBe('16.22')
        get.mockRestore()
        set.mockRestore()
    })
})

describe('getPatchesWithLastPlayed', () => {
    beforeEach(() => {
        database.reset()
    })

    test('keeps the database order and reads the last game as UTC', async () => {
        answerByTable({
            execute: () => [
                { last_seen: '2026-11-25T18:04:05.123Z', patch: '16.22' },
                { last_seen: null, patch: '16.21' },
            ],
        })

        expect(await getPatchesWithLastPlayed()).toEqual([
            {
                lastPlayed: new Date('2026-11-25T18:04:05.123Z'),
                patch: '16.22',
            },
            { lastPlayed: null, patch: '16.21' },
        ])
    })
})
