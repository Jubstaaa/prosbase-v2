export interface SearchPlayerResult {
    id: number
    slug: string
    rosterName: string | null
    realName: string | null
    role: string | null
    photo: string | null
    isRetired: boolean
    team: { name: string; slug: string; logo: string | null } | null
    nationalities: { code: string }[]
}

export interface SearchTeamResult {
    id: number
    slug: string
    name: string
    shortName: string | null
    logo: string | null
    regionCode: string | null
}

export interface SearchLeagueResult {
    id: number
    slug: string
    name: string
    shortName: string | null
    regionCode: string | null
}

export interface SearchChampionResult {
    id: string
    name: string
    title: string | null
}

export interface SearchResults {
    players: SearchPlayerResult[]
    teams: SearchTeamResult[]
    leagues: SearchLeagueResult[]
    champions: SearchChampionResult[]
}
