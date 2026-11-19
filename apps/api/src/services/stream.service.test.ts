import { beforeEach, describe, expect, test } from 'bun:test'
import { SHARED_REDIS_KEYS } from '@prosbase/types'
import { redis } from '../test/setup.ts'
import { getStreams } from './stream.service.ts'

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
})
