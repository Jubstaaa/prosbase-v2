import type { DataFreshness } from '@prosbase/shared/api'
import type { PopularChampion } from '@prosbase/shared/player'

import { db, matchInfo } from '@prosbase/db'
import { and, desc, isNotNull, sql } from 'drizzle-orm'

import { getLatestPatch } from '../../domain/patches.ts'
import { getLatestMatchEnd } from '../probuilds/probuilds.service.ts'

const WINDOW_DAYS = 3

export async function getPopularChampions(
    limit: number
): Promise<{ data: PopularChampion[]; freshness: DataFreshness }> {
    const rows = await db
        .select({
            championId: matchInfo.championId,
            picks: sql<number>`count(*)::int`,

            share: sql<number>`round(100.0 * count(*) / sum(count(*)) over (), 1)::float8`,
        })
        .from(matchInfo)
        .where(
            and(
                isNotNull(matchInfo.championId),
                sql`${matchInfo.gameStartTime} > now() - interval '${sql.raw(String(WINDOW_DAYS))} days'`
            )
        )
        .groupBy(matchInfo.championId)
        .orderBy(desc(sql`count(*)`))
        .limit(limit)

    const [latestMatchEnd, patch] = await Promise.all([
        getLatestMatchEnd(),
        getLatestPatch(),
    ])

    return {
        data: rows
            .filter(
                (
                    row
                ): row is {
                    championId: number
                    picks: number
                    share: number
                } => row.championId !== null
            )
            .map(row => ({
                championId: row.championId,
                picks: row.picks,
                share: row.share,
            })),
        freshness: {
            patch,
            scope: `pro solo queue, last ${WINDOW_DAYS} days`,
            updatedAt: latestMatchEnd ? latestMatchEnd.toISOString() : null,
        },
    }
}
