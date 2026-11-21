import type { DataFreshness, PopularChampion } from '@prosbase/shared'
import { db, matchInfo } from '@prosbase/db'
import { and, desc, isNotNull, sql } from 'drizzle-orm'
import { getLatestMatchEnd } from '../probuilds/probuilds.service.ts'
import { getLatestPatch } from '../../lib/patches.ts'

// 3 days rather than 7: pick counts read off match_info alone, which the
// (champion_id, game_start_time) index serves in ~350ms at 3 days but ~1.4s at 7.
// Joining teams_match_info for a win rate costs 6-7x more, so that is left to the
// champion detail pages. A 3-day window is also a truer read of the current meta.
const WINDOW_DAYS = 3

export async function getPopularChampions(limit: number): Promise<{ data: PopularChampion[]; freshness: DataFreshness }> {
    const rows = await db
        .select({
            championId: matchInfo.championId,
            picks: sql<number>`count(*)::int`,
            // sum(...) over () spans every champion group before LIMIT is applied,
            // so the share is of all games in the window — not of the top N.
            share: sql<number>`round(100.0 * count(*) / sum(count(*)) over (), 1)::float8`,
        })
        .from(matchInfo)
        .where(
            and(isNotNull(matchInfo.championId), sql`${matchInfo.gameStartTime} > now() - interval '${sql.raw(String(WINDOW_DAYS))} days'`),
        )
        .groupBy(matchInfo.championId)
        .orderBy(desc(sql`count(*)`))
        .limit(limit)

    const [latestMatchEnd, patch] = await Promise.all([getLatestMatchEnd(), getLatestPatch()])

    return {
        data: rows
            .filter((row): row is { championId: number; picks: number; share: number } => row.championId !== null)
            .map((row) => ({ championId: row.championId, picks: row.picks, share: row.share })),
        freshness: {
            updatedAt: latestMatchEnd ? latestMatchEnd.toISOString() : null,
            patch,
            scope: `pro solo queue, last ${WINDOW_DAYS} days`,
        },
    }
}
