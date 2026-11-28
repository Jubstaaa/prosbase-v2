import { db, matchInfo } from '@prosbase/db'
import { and, desc, isNotNull, sql } from 'drizzle-orm'

import { cacheRedis } from '../redis.ts'

const LATEST_PATCH_KEY = 'latest-patch'

export interface PatchLastPlayed {
    lastPlayed: Date | null
    patch: string
}

export async function getLatestPatch(): Promise<null | string> {
    const cached = await cacheRedis.get(LATEST_PATCH_KEY).catch(() => null)
    if (cached) return cached

    const [row] = await db
        .select({ patch: matchInfo.patch })
        .from(matchInfo)
        .where(
            and(isNotNull(matchInfo.gameStartTime), isNotNull(matchInfo.patch))
        )
        .orderBy(desc(matchInfo.gameStartTime))
        .limit(1)

    if (row?.patch)
        await cacheRedis
            .set(LATEST_PATCH_KEY, row.patch, 'EX', 600)
            .catch(() => null)
    return row?.patch ?? null
}

export async function getPatchesWithLastPlayed(): Promise<PatchLastPlayed[]> {
    const rows = await db.execute<{
        last_seen: null | string
        patch: string
    }>(sql`
        WITH RECURSIVE p AS (
            SELECT (SELECT min(patch) FROM summoners_match_info WHERE patch IS NOT NULL) AS patch
            UNION ALL
            SELECT (SELECT min(patch) FROM summoners_match_info WHERE patch > p.patch)
            FROM p WHERE p.patch IS NOT NULL
        )
        -- game_start_time holds UTC; raw SQL skips Drizzle's decoding, so it is sent as ISO text.
        SELECT patch, to_char(last_seen, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_seen FROM (
            SELECT patch,
                   (SELECT max(game_start_time) FROM summoners_match_info m WHERE m.patch = p.patch) AS last_seen
            FROM p WHERE patch IS NOT NULL
        ) ordered
        ORDER BY ordered.last_seen DESC NULLS LAST
    `)

    return rows.map(({ last_seen, patch }) => ({
        lastPlayed: last_seen ? new Date(last_seen) : null,
        patch,
    }))
}
