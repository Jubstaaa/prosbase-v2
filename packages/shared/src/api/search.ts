export interface SearchChampionResult {
    id: string
    name: string
    title: null | string
}

export interface SearchLeagueResult {
    id: number
    name: string
    regionCode: null | string
    shortName: null | string
    slug: string
}

export interface SearchPlayerResult {
    id: number
    isRetired: boolean
    nationalities: { code: string }[]
    photo: null | string
    realName: null | string
    role: null | string
    rosterName: null | string
    slug: string
    team: null | { logo: null | string; name: string; slug: string }
}

export interface SearchResults {
    champions: SearchChampionResult[]
    leagues: SearchLeagueResult[]
    players: SearchPlayerResult[]
    summoners: SearchSummonerResult[]
    teams: SearchTeamResult[]
}

export interface SearchSummonerResult {
    gameName: string
    id: string
    leaguePoints: null | number
    player: null | {
        photo: null | string
        rosterName: null | string
        slug: string
    }

    previousName: null | string
    profileIcon: null | number
    rank: null | string
    region: string
    tagLine: string
}

export interface SearchTeamResult {
    id: number
    logo: null | string
    name: string
    regionCode: null | string
    shortName: null | string
    slug: string
}
