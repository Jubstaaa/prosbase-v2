export interface EsportsBracketMatch {
    id: string
    state: EsportsMatchState
    teams: EsportsEventTeam[]
}

export interface EsportsEvent {
    bestOf: number
    blockName: null | string
    league: EsportsLeagueRef
    matchId: string
    startTime: string
    state: EsportsMatchState
    streams: EsportsMedia[]
    teams: EsportsEventTeam[]
}

export interface EsportsEventPlayer {
    champion: string
    name: string
}

export interface EsportsEventTeam extends EsportsTeamRef {
    gameWins: number
    outcome: 'loss' | 'win' | null
    record: EsportsRecord | null
}

export type EsportsFrameState = 'finished' | 'in_game' | 'paused'

export interface EsportsGame {
    blueTeamId: null | string
    events?: EsportsGameEvent[] | undefined
    id: string
    number: number
    redTeamId: null | string
    snapshot: EsportsGameSnapshot | null
    state: EsportsMatchState
    vods: EsportsMedia[]
}

export interface EsportsGameEvent {
    dragon?: string | undefined
    gameSeconds: number
    id: number
    isFirstBlood?: boolean | undefined
    killers?: EsportsEventPlayer[] | undefined
    multikill?: number | undefined
    side: 'blue' | 'red'
    type: EsportsGameEventType
    victims?: EsportsEventPlayer[] | undefined
}

export type EsportsGameEventType =
    'ace' | 'baron' | 'dragon' | 'inhibitor' | 'kill' | 'multikill' | 'tower'

export interface EsportsGameSnapshot {
    blue: EsportsSide
    blueWinProbability?: null | number | undefined
    frameState: EsportsFrameState | null
    frameTime: null | string
    hasStats: boolean
    patch: null | string
    red: EsportsSide
}

export interface EsportsGoldPoint {
    blue: number
    blueWinProbability?: number | undefined
    minute: number
    red: number
    stats?: undefined | { blue: EsportsMinuteStats; red: EsportsMinuteStats }
}

export interface EsportsLeagueRef {
    image: null | string
    name: string
    slug: string
}

export interface EsportsLeagueTournaments {
    league: EsportsLeagueRef
    prosbaseSlugs: string[]
    tournaments: EsportsTournament[]
}

export interface EsportsMatch {
    bestOf: number
    blockName: null | string
    games: EsportsGame[]
    league: EsportsLeagueRef
    matchId: string
    startTime: null | string
    state: EsportsMatchState
    streams: EsportsMedia[]
    teams: EsportsEventTeam[]
    tournamentId: null | string
    updatedAt: string
}

export type EsportsMatchState = 'completed' | 'inProgress' | 'unstarted'

export interface EsportsMedia {
    label: string
    language: string
    languageName: string
    locale: string
    provider: string
    url: string
}

export interface EsportsMinuteStats {
    dragons: number
    kills: number
    towers: number
}

export interface EsportsPlayerLine {
    assists: number
    champion: string
    cs: number
    damageShare: null | number
    deaths: number
    esportsPlayerId: null | string
    gold: number
    hp: number
    items: number[]
    killParticipation: null | number
    kills: number
    level: number
    maxHp: number
    name: string
    participantId: number
    photo: null | string
    prosbaseSlug: null | string
    role: string
    summonerName: string
    wardsPlaced: null | number
}

export interface EsportsRecord {
    losses: number
    wins: number
}

export interface EsportsSchedule {
    leagues: EsportsLeagueRef[]
    live: EsportsEvent[]
    recent: EsportsEvent[]
    upcoming: EsportsEvent[]
    updatedAt: string
}

export interface EsportsSide {
    barons: number
    dragons: string[]
    gold: number
    inhibitors: number
    kills: number
    players: EsportsPlayerLine[]
    teamId: string
    towers: number
}

export interface EsportsStandingRow {
    ordinal: number
    record: EsportsRecord | null
    team: EsportsTeamRef
}

export interface EsportsStandings {
    stages: EsportsStandingStage[]
    tournamentId: string
}

export interface EsportsStandingSection {
    matches: EsportsBracketMatch[]
    name: string
    rankings: EsportsStandingRow[]
}

export interface EsportsStandingStage {
    name: string
    sections: EsportsStandingSection[]
    slug: string
}

export interface EsportsTeamRef {
    code: string
    id: null | string
    image: null | string
    name: string
    prosbaseSlug: null | string
}

export interface EsportsTournament {
    endDate: string
    id: string
    label: string
    slug: string
    startDate: string
}

export const FEED_SETTLED_MS = 10 * 60_000
