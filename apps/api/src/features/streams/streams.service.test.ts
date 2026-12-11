import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import { createLogger } from '@/logger.ts'
import { redis } from '@/test/setup.ts'

import { getStreams } from './streams.service.ts'

const STREAM = {
    player: {
        nationalities: [],
        photo: null,
        role: 'mid',
        rosterName: 'Faker',
        slug: 'faker',
    },
    username: 'faker',
    viewerCount: 1000,
}

beforeEach(() => {
    redis.entries.clear()
})

describe('getStreams', () => {
    test('reads the live streams the worker stored under the shared key', async () => {
        expect(SHARED_REDIS_KEYS.liveStreams).toBe('streams:live')
        redis.entries.set(
            SHARED_REDIS_KEYS.liveStreams,
            JSON.stringify([STREAM])
        )

        expect(await getStreams({ limit: 10, offset: 0 })).toEqual({
            data: [STREAM],
            total: 1,
        })
    })

    test('a stored list in an unexpected shape shows no streams', async () => {
        redis.entries.set(
            SHARED_REDIS_KEYS.liveStreams,
            JSON.stringify([{ username: 'faker', viewers: 10 }])
        )

        expect(await getStreams({ limit: 10, offset: 0 })).toEqual({
            data: [],
            total: 0,
        })
    })

    test('a stored value that is not JSON shows no streams and is logged', async () => {
        redis.entries.set(
            SHARED_REDIS_KEYS.liveStreams,
            '[{"username": "faker"'
        )
        const logged = vi.spyOn(createLogger('streams'), 'error')

        expect(await getStreams({ limit: 10, offset: 0 })).toEqual({
            data: [],
            total: 0,
        })
        expect(logged).toHaveBeenCalledTimes(1)
        logged.mockRestore()
    })

    test('a list in another shape is logged with what did not match', async () => {
        redis.entries.set(
            SHARED_REDIS_KEYS.liveStreams,
            JSON.stringify([{ username: 'faker', viewers: 10 }])
        )
        const logged = vi.spyOn(createLogger('streams'), 'error')

        await getStreams({ limit: 10, offset: 0 })

        expect((logged.mock.calls[0]![0] as { issue: string }).issue).toContain(
            'viewerCount'
        )
        logged.mockRestore()
    })

    test('a Redis failure shows no streams and is logged', async () => {
        const failure = new Error('redis down')
        const get = vi
            .spyOn(redis, 'get')
            .mockImplementation(() => Promise.reject(failure))
        const logged = vi.spyOn(createLogger('streams'), 'error')

        expect(await getStreams({ limit: 10, offset: 0 })).toEqual({
            data: [],
            total: 0,
        })
        expect(logged).toHaveBeenCalledWith(
            { err: failure },
            'Reading live streams failed, showing none'
        )

        get.mockRestore()
        logged.mockRestore()
    })
})
