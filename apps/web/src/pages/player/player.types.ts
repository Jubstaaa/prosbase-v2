export interface PlayerPeak {
    rank: string | null
    leaguePoints: number
    region: string | null
    split: string | null
    regionPosition: number | null
}

export interface PlayerPeakContextProps {
    peak?: PlayerPeak | null
}
