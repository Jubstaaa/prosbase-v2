export interface Team {
    id: number
    name: string | null
    shortName: string | null
    slug: string
    teamRegionId: number | null
    teamDescription: string | null
    logo: string | null
    leaguepediaId: number | null
    isDisbanded: boolean
    createdAt: Date
    updatedAt: Date | null
}

export interface TeamRegion {
    id: number
    name: string
    code: string
}

export interface TeamSocialMediaLink {
    id: number
    platform: string
    link: string
    teamId: number
}

export interface League {
    id: number
    name: string | null
    slug: string
    logo: string | null
    order: number
}

export interface TeamLeague {
    teamId: number
    leagueId: number
}
