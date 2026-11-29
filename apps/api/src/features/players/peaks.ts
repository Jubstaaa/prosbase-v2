import type { PlayerPeak } from '@prosbase/shared/player'

import { db, peakHistory, seasons, splits } from '@prosbase/db'
import { desc, eq, sql } from 'drizzle-orm'

export type PeakRow = Awaited<ReturnType<typeof loadPeakHistory>>[number]

export function loadPeakHistory(playerId: number) {
    return db
        .select({
            leaguePoints: peakHistory.leaguePoints,
            puuid: peakHistory.summonerId,
            rank: peakHistory.rank,
            region: peakHistory.region,
            regionPosition: peakHistory.regionPosition,
            seasonId: splits.seasonId,
            seasonName: seasons.name,
            seasonOrder: seasons.order,
            splitId: peakHistory.splitId,
            splitName: splits.name,
            splitOrder: splits.order,
        })
        .from(peakHistory)
        .leftJoin(splits, eq(splits.id, peakHistory.splitId))
        .leftJoin(seasons, eq(seasons.id, splits.seasonId))
        .where(eq(peakHistory.playerId, playerId))
        .orderBy(
            desc(peakHistory.score),
            sql`${peakHistory.splitId} DESC NULLS LAST`
        )
}

export function toPeak(row: PeakRow | undefined): PlayerPeak {
    return {
        leaguePoints: row?.leaguePoints ?? 0,
        rank: row?.rank ?? null,
        region: row?.region ?? null,
        regionPosition: row?.regionPosition ?? null,
        split: row?.seasonName
            ? [row.seasonName, row.splitName].filter(Boolean).join(' ')
            : null,
    }
}
