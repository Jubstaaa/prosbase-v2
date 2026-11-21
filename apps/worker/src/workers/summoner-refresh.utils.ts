import type { RiotLeagueEntry } from '@prosbase/shared'
import { rankLabel } from './ranked.ts'

export const EMPTY_RESPONSES_BEFORE_UNRANKED = 3

export interface RankState {
    rank: string | null
    leaguePoints: number | null
    wins: number | null
    losses: number | null
}

// league-v4 sometimes answers with an empty list for an account that is still ranked.
// A stored rank therefore survives until the empty answer has repeated enough times in
// a row; one blip must not wipe it.
export function nextRankState(stored: RankState, soloQueue: RiotLeagueEntry | undefined, emptyStreak: number): RankState {
    if (soloQueue) {
        return {
            rank: rankLabel(soloQueue),
            leaguePoints: soloQueue.leaguePoints,
            wins: soloQueue.wins,
            losses: soloQueue.losses,
        }
    }

    if (stored.rank && emptyStreak < EMPTY_RESPONSES_BEFORE_UNRANKED) return stored

    return { rank: null, leaguePoints: 0, wins: 0, losses: 0 }
}
