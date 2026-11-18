import { summoners } from '@prosbase/db'
import { sql } from 'drizzle-orm'

export const summonerRankScore = sql<number>`CASE
    WHEN ${summoners.rank} LIKE 'CHALLENGER%' THEN 30
    WHEN ${summoners.rank} LIKE 'GRANDMASTER%' THEN 29
    WHEN ${summoners.rank} LIKE 'MASTER%' THEN 28
    WHEN ${summoners.rank} LIKE 'DIAMOND I' THEN 27
    WHEN ${summoners.rank} LIKE 'DIAMOND II' THEN 26
    WHEN ${summoners.rank} LIKE 'DIAMOND III' THEN 25
    WHEN ${summoners.rank} LIKE 'DIAMOND IV' THEN 24
    WHEN ${summoners.rank} LIKE 'EMERALD I' THEN 23
    WHEN ${summoners.rank} LIKE 'EMERALD II' THEN 22
    WHEN ${summoners.rank} LIKE 'EMERALD III' THEN 21
    WHEN ${summoners.rank} LIKE 'EMERALD IV' THEN 20
    ELSE 0
END`

interface RankedRow {
    rankScore: number
    leaguePoints: number | null
}

export function byRankThenLeaguePoints(a: RankedRow, b: RankedRow) {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore
    return (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)
}
