import { db, matchInfo } from '@prosbase/db'
import { and, desc, isNotNull } from 'drizzle-orm'
import { cacheRedis } from '../redis.ts'

const LATEST_PATCH_KEY = 'latest-patch'

// The patch of the newest recorded game, via the game_start_time index (~60ms). Cached
// briefly: it changes once every two weeks. The cache only saves that query, so a Redis
// failure on either side falls back to running it.
export async function getLatestPatch(): Promise<string | null> {
    const cached = await cacheRedis.get(LATEST_PATCH_KEY).catch(() => null)
    if (cached) return cached

    const [row] = await db
        .select({ patch: matchInfo.patch })
        .from(matchInfo)
        .where(and(isNotNull(matchInfo.gameStartTime), isNotNull(matchInfo.patch)))
        .orderBy(desc(matchInfo.gameStartTime))
        .limit(1)

    if (row?.patch) await cacheRedis.set(LATEST_PATCH_KEY, row.patch, 'EX', 600).catch(() => null)
    return row?.patch ?? null
}
