import { db, peakHistory, seasons, splits } from '@prosbase/db'
import { desc, eq, sql } from 'drizzle-orm'
import type { PlayerPeak } from '@prosbase/shared'

export type PeakRow = Awaited<ReturnType<typeof loadPeakHistory>>[number]

// Best first: every pick below is the first matching row, so ranking stays in peakScore().
export function loadPeakHistory(playerId: number) {
    return db
        .select({
            summonerId: peakHistory.summonerId,
            splitId: peakHistory.splitId,
            region: peakHistory.region,
            rank: peakHistory.rank,
            leaguePoints: peakHistory.leaguePoints,
            regionPosition: peakHistory.regionPosition,
            seasonId: splits.seasonId,
            seasonName: seasons.name,
            seasonOrder: seasons.order,
            splitName: splits.name,
            splitOrder: splits.order,
        })
        .from(peakHistory)
        .leftJoin(splits, eq(splits.id, peakHistory.splitId))
        .leftJoin(seasons, eq(seasons.id, splits.seasonId))
        .where(eq(peakHistory.playerId, playerId))
        .orderBy(desc(peakHistory.score), sql`${peakHistory.splitId} DESC NULLS LAST`)
}

export function toPeak(row: PeakRow | undefined): PlayerPeak {
    return {
        rank: row?.rank ?? null,
        leaguePoints: row?.leaguePoints ?? 0,
        region: row?.region ?? null,
        split: row?.seasonName ? [row.seasonName, row.splitName].filter(Boolean).join(' ') : null,
        regionPosition: row?.regionPosition ?? null,
    }
}
