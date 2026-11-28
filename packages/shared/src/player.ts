import type { LiveStream } from './stream.ts'

export interface PlayerAccountPeaks {
    allTimePeak: PlayerPeak
    seasonPeak: PlayerPeak
}

export interface PlayerAccountPlacements {
    global: PlayerPlacement
    region: PlayerPlacement
}

export interface PlayerLeague {
    id: number
    name: string
    slug: string
}

export interface PlayerListFilters {
    cursor?: string
    limit?: number
    role?: string
    search?: string
    women?: boolean
}

export interface PlayerListRow<TDate = string> {
    birthdate: null | string
    createdAt: TDate
    id: number
    isRetired: boolean
    nationalities: PlayerNationality[]
    peakLp: number
    photo: null | string
    realName: null | string
    role: null | string
    rosterName: null | string
    slug: string
    team: null | PlayerTeam<TDate>
    teamId: null | number
    updatedAt: null | TDate
}

export interface PlayerNationality {
    code: string
}

export interface PlayerOverview<TDate = string> {
    accounts: PlayerOverviewAccount<TDate>[]
    countryCode: null | string
    peakSummaryByAccount: Record<string, PlayerAccountPeaks>
    placementsByAccount: Record<string, PlayerAccountPlacements>
    playerId: number
    realName: null | string
    role: null | string
    rosterName: null | string
    slug: string
    summary: PlayerOverviewSummary<TDate>
}

export interface PlayerOverviewAccount<TDate = string> {
    countryCode: null | string
    createdAt: TDate
    gameName: string
    id: string
    leaguePoints: null | number
    losses: null | number
    peakedLp: null | number
    peakedRank: null | string
    profileIcon: null | number
    rank: null | string
    region: string
    role: null | string
    tagLine: string
    updatedAt: null | TDate
    wins: null | number
}

export interface PlayerOverviewSummary<
    TDate = string,
> extends PlayerAccountPeaks {
    currentRank: { leaguePoints: number; rank: null | string }
    lastUpdated: null | TDate
    selectedAccountId: null | string
    totalGames: number
    totalLosses: number
    totalWins: number
    winRate: number
}

export interface PlayerPeak {
    leaguePoints: number
    rank: null | string
    region: null | string
    regionPosition: null | number
    split: null | string
}

export interface PlayerPlacement {
    country: null | number
    label: string
    overall: null | number
    role: null | number
    roleCountry: null | number
}

export interface PlayerProfile<TDate = string> extends PlayerListRow<TDate> {
    deathdate: null | string
    leagues: PlayerLeague[]
    peakLeaguePoints: null | number
    peakRank: null | string
    peakRegion: null | string
    peakSplitId: null | number
    socialLinks: PlayerSocialLink<TDate>[]
    source: string
    stream: LiveStream | null
    summoners: PlayerSummoner[]
    womenLeague: boolean | null
}

export interface PlayerSocialLink<TDate = string> {
    createdAt: TDate
    id: number
    link: string
    platform: string
    playerId: number
}

export interface PlayerSummoner {
    gameName: string
    id: string
    leaguePoints: null | number
    losses: null | number
    profileIcon: null | number
    rank: null | string
    region: { code: string; name: string }
    tagLine: string
    wins: null | number
}

export interface PlayerTeam<TDate = string> {
    createdAt: TDate
    hasOrganization: boolean
    id: number
    isDisbanded: boolean
    isRenamed: boolean
    logo: null | string
    name: string
    regionCode: null | string
    shortName: null | string
    slug: string
    updatedAt: null | TDate
}
