import type { PageMeta } from '../api/api.ts'

export interface LeaderboardLeague {
    name: string
    shortName: null | string
    slug: string
}

export interface LeaderboardPlayer {
    id: number
    nationalities: { code: string }[]
    photo: null | string
    role: null | string
    rosterName: null | string
    slug: string
    team: LeaderboardTeam | null
}

export interface LeaderboardQuery {
    country?: string[]
    hasTeam?: string
    league?: string[]
    limit?: number
    page?: number
    region?: string[]
    role?: string[]
    search?: string
    team?: string[]
    women?: boolean
}

export interface LeaderboardResponse {
    data: LeaderboardRow[]
    meta: PageMeta
}

export interface LeaderboardRow {
    leaguePoints: null | number
    losses: null | number
    peakedLp: null | number
    peakedRank: null | string
    player: LeaderboardPlayer
    rank: null | string
    region: { code: string }
    wins: null | number
}

export interface LeaderboardTeam {
    leagues: LeaderboardLeague[]
    logo: null | string
    name: string
    slug: string
}
