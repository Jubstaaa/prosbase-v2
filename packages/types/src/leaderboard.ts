import type { PageMeta } from './api.ts'

export interface LeaderboardQuery {
    page?: number
    limit?: number
    search?: string
    region?: string[]
    role?: string[]
    hasTeam?: string
    league?: string[]
    country?: string[]
    team?: string[]
    women?: boolean
    version?: string
}

export interface LeaderboardFilters {
    search?: string
    regionCodes?: string[]
    roles?: string[]
    hasTeam?: string
    leagueIds?: number[]
    countryCodes?: string[]
    teamIds?: number[]
    women?: boolean
    version?: string
    limit: number
    offset: number
}

export interface LeaderboardLeague {
    name: string
    shortName: string | null
    slug: string
}

export interface LeaderboardTeam {
    name: string
    logo: string | null
    slug: string
    leagues: LeaderboardLeague[]
}

export interface LeaderboardPlayer {
    id: number
    rosterName: string | null
    slug: string
    photo: string | null
    role: string | null
    nationalities: { code: string }[]
    team: LeaderboardTeam | null
}

export interface LeaderboardRow {
    rank: string | null
    leaguePoints: number | null
    wins: number | null
    losses: number | null
    peakedLp: number | null
    peakedRank: string | null
    region: { code: string }
    player: LeaderboardPlayer
}

export interface LeaderboardMeta extends PageMeta {
    version: string
}

export interface LeaderboardResponse {
    data: LeaderboardRow[]
    meta: LeaderboardMeta
}
