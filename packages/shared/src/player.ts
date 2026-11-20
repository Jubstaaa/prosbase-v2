import type { Role, RoleType } from './constants.ts'
import type { LiveStream } from './stream.ts'

export interface Player {
    id: number
    realName: string | null
    rosterName: string | null
    slug: string
    birthdate: Date | null
    role: Role | null
    roleType: RoleType | null
    teamId: number | null
    photo: string | null
    lolfandomLink: string | null
    countryOfBirthId: number | null
    leaguepediaId: number | null
    createdAt: Date
    updatedAt: Date | null
}

export interface Country {
    id: number
    code: string
    name: string
    fullName: string
    continentCode: string
    status: boolean
}

export interface Ghost {
    id: number
    summonerId: number
    teamId: number | null
    playerOld: string | null
    countryId: number | null
    name: string | null
    surname: string | null
    role: string | null
    proof: string | null
    socialMediaAccounts: string | null
    playerId: number | null
}

export interface PlayerListFilters {
    search?: string
    role?: string
    women?: boolean
    cursor?: string
    limit?: number
}

export interface PlayerNationality {
    code: string
}

// TDate is how timestamps are represented: Date inside the API, an ISO string once the
// response has been through JSON, which is the default every client sees.
export interface PlayerTeam<TDate = string> {
    id: number
    name: string
    shortName: string | null
    slug: string
    logo: string | null
    regionCode: string | null
    isDisbanded: boolean
    isRenamed: boolean
    hasOrganization: boolean
    createdAt: TDate
    updatedAt: TDate | null
}

export interface PlayerListRow<TDate = string> {
    id: number
    rosterName: string | null
    realName: string | null
    slug: string
    role: string | null
    photo: string | null
    teamId: number | null
    isRetired: boolean
    birthdate: string | null
    createdAt: TDate
    updatedAt: TDate | null
    peakLp: number
    team: PlayerTeam<TDate> | null
    nationalities: PlayerNationality[]
}

export interface PlayerSocialLink<TDate = string> {
    id: number
    playerId: number
    platform: string
    link: string
    createdAt: TDate
}

export interface PlayerLeague {
    id: number
    name: string
    slug: string
}

export interface PlayerSummoner {
    id: string
    gameName: string
    tagLine: string
    region: { code: string; name: string }
    rank: string | null
    leaguePoints: number | null
    wins: number | null
    losses: number | null
    profileIcon: number | null
}

export interface PlayerProfile<TDate = string> extends PlayerListRow<TDate> {
    source: string
    deathdate: string | null
    peakRank: string | null
    peakLeaguePoints: number | null
    peakRegion: string | null
    peakSplitId: number | null
    womenLeague: boolean | null
    socialLinks: PlayerSocialLink<TDate>[]
    leagues: PlayerLeague[]
    summoners: PlayerSummoner[]
    stream: LiveStream | null
}

export interface PlayerPeak {
    rank: string | null
    leaguePoints: number
    region: string | null
    split: string | null
    regionPosition: number | null
}

export interface PlayerAccountPeaks {
    seasonPeak: PlayerPeak
    allTimePeak: PlayerPeak
}

export interface PlayerPlacement {
    label: string
    overall: number | null
    role: number | null
    country: number | null
    roleCountry: number | null
}

export interface PlayerAccountPlacements {
    global: PlayerPlacement
    region: PlayerPlacement
}

export interface PlayerOverviewAccount<TDate = string> {
    id: string
    gameName: string
    tagLine: string
    region: string
    profileIcon: number | null
    role: string | null
    countryCode: string | null
    rank: string | null
    leaguePoints: number | null
    wins: number | null
    losses: number | null
    peakedRank: string | null
    peakedLp: number | null
    createdAt: TDate
    updatedAt: TDate | null
}

export interface PlayerOverviewSummary<TDate = string> extends PlayerAccountPeaks {
    selectedAccountId: string | null
    currentRank: { rank: string | null; leaguePoints: number }
    totalWins: number
    totalLosses: number
    totalGames: number
    winRate: number
    lastUpdated: TDate | null
}

export interface PlayerOverview<TDate = string> {
    playerId: number
    slug: string
    rosterName: string | null
    realName: string | null
    role: string | null
    countryCode: string | null
    summary: PlayerOverviewSummary<TDate>
    peakSummaryByAccount: Record<string, PlayerAccountPeaks>
    placementsByAccount: Record<string, PlayerAccountPlacements>
    accounts: PlayerOverviewAccount<TDate>[]
}
