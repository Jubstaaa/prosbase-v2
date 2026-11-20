import { describe, expect, test } from 'bun:test'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import { dropLeaderboardResponseCache } from './leaderboard-update.ts'

function fakeCacheRedis(keys: string[]) {
    const entries = new Set(keys)
    const patterns: string[] = []
    return {
        entries,
        patterns,
        scanStream: ({ match }: { match: string }) => {
            patterns.push(match)
            const prefix = match.replace(/\*$/, '')
            return (function* () {
                yield [...entries].filter((key) => key.startsWith(prefix))
            })()
        },
        unlink: (...unlinked: string[]) => Promise.resolve(unlinked.filter((key) => entries.delete(key)).length),
    }
}

describe('dropLeaderboardResponseCache', () => {
    // The API's response cache writes `leaderboard:<path>:<params>`; production entries live
    // under that prefix, so the worker must keep scanning exactly it.
    test('drops the API leaderboard responses and nothing else', async () => {
        expect(SHARED_REDIS_KEYS.leaderboardCachePattern).toBe('leaderboard:*')
        const cacheRedis = fakeCacheRedis(['leaderboard:/api/leaderboard:page=1', 'lbsnap:abc:cur', 'players:/api/players/faker:'])

        await dropLeaderboardResponseCache(cacheRedis as never)

        expect(cacheRedis.patterns).toEqual([SHARED_REDIS_KEYS.leaderboardCachePattern])
        expect([...cacheRedis.entries].sort()).toEqual(['lbsnap:abc:cur', 'players:/api/players/faker:'])
    })
})
