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

export interface SearchSummonerResult {
    id: string
    gameName: string
    tagLine: string
    region: string
    rank: string | null
    leaguePoints: number | null
    profileIcon: number | null
    // Set when the account was found by a Riot ID it no longer uses, so the UI can show
    // why a result whose name does not match the query is in the list.
    previousName: string | null
    player: { slug: string; rosterName: string | null; photo: string | null } | null
}

export interface SearchResults {
    players: SearchPlayerResult[]
    teams: SearchTeamResult[]
    leagues: SearchLeagueResult[]
    champions: SearchChampionResult[]
    summoners: SearchSummonerResult[]
}
