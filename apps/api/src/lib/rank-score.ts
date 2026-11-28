import { ladderScore, summoners } from '@prosbase/db'

export const summonerRankScore = ladderScore(summoners.rank)

interface RankedRow {
    leaguePoints: null | number
    rankScore: number
}

export function byRankThenLeaguePoints(a: RankedRow, b: RankedRow) {
    if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore
    return (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)
}
