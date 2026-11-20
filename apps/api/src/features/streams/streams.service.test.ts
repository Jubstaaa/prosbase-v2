import { beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import { createLogger } from '../../logger.ts'
import { redis } from '../../test/setup.ts'
import { getStreams } from './streams.service.ts'

const STREAM = {
    username: 'faker',
    viewerCount: 1000,
    player: { rosterName: 'Faker', slug: 'faker', photo: null, role: 'mid', nationalities: [] },
}

beforeEach(() => {
    redis.entries.clear()
})

describe('getStreams', () => {
    // The worker's stream-status job writes this key; production data lives under it.
    test('reads the live streams the worker stored under the shared key', async () => {
        expect(SHARED_REDIS_KEYS.liveStreams).toBe('streams:live')
        redis.entries.set(SHARED_REDIS_KEYS.liveStreams, JSON.stringify([STREAM]))

        expect(await getStreams({ limit: 10, offset: 0 })).toEqual({ data: [STREAM], total: 1 })
    })

    test('a Redis failure shows no streams and is logged', async () => {
        const failure = new Error('redis down')
        const get = spyOn(redis, 'get').mockImplementation(async () => {
            throw failure
        })
        const logged = spyOn(createLogger('streams'), 'error')

        expect(await getStreams({ limit: 10, offset: 0 })).toEqual({ data: [], total: 0 })
        expect(logged).toHaveBeenCalledWith({ err: failure }, 'Reading live streams failed, showing none')

        get.mockRestore()
        logged.mockRestore()
    })
})
