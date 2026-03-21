export interface Summoner {
    id: number
    playerId: number | null
    puuid: string | null
    encryptedSummonerId: string | null
    accountId: string | null
    gameName: string | null
    tagLine: string | null
    summonerRegionId: number
    rank: string | null
    profileIcon: number
    leaguePoints: number
    peakedLp: number
    peakedRank: string | null
    peakedWins: number
    peakedLosses: number
    wins: number
    losses: number
    summonerLevel: number
    createdAt: Date
    updatedAt: Date | null
}

export interface SummonerRegion {
    id: number
    order: number
    name: string
    region: string
    code: string
}

export interface SummonerArchive {
    id: number
    splitId: number
    summonerId: number
    rank: string | null
    leaguePoints: number
    peakedLp: number
    peakedRank: string | null
    peakedWins: number
    peakedLosses: number
    wins: number
    losses: number
    createdAt: Date
}
