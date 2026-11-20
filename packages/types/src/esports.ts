export type EsportsMatchState = 'unstarted' | 'inProgress' | 'completed'

export interface EsportsLeagueRef {
    slug: string
    name: string
    image: string | null
}

export interface EsportsTeamRef {
    id: string | null
    name: string
    code: string
    image: string | null
    prosbaseSlug: string | null
}

export interface EsportsRecord {
    wins: number
    losses: number
}

export interface EsportsEventTeam extends EsportsTeamRef {
    gameWins: number
    outcome: 'win' | 'loss' | null
    record: EsportsRecord | null
}

export interface EsportsMedia {
    provider: string
    locale: string
    language: string
    languageName: string
    label: string
    url: string
}

export interface EsportsEvent {
    matchId: string
    startTime: string
    state: EsportsMatchState
    blockName: string | null
    league: EsportsLeagueRef
    bestOf: number
    teams: EsportsEventTeam[]
    streams: EsportsMedia[]
}

export interface EsportsSchedule {
    leagues: EsportsLeagueRef[]
    live: EsportsEvent[]
    upcoming: EsportsEvent[]
    recent: EsportsEvent[]
    updatedAt: string
}

export interface EsportsPlayerLine {
    participantId: number
    esportsPlayerId: string | null
    summonerName: string
    name: string
    champion: string
    role: string
    level: number
    kills: number
    deaths: number
    assists: number
    cs: number
    gold: number
    hp: number
    maxHp: number
    items: number[]
    killParticipation: number | null
    damageShare: number | null
    wardsPlaced: number | null
    prosbaseSlug: string | null
    photo: string | null
}

export interface EsportsSide {
    teamId: string
    gold: number
    kills: number
    towers: number
    inhibitors: number
    barons: number
    dragons: string[]
    players: EsportsPlayerLine[]
}

export type EsportsFrameState = 'in_game' | 'paused' | 'finished'

export interface EsportsGameSnapshot {
    hasStats: boolean
    frameState: EsportsFrameState | null
    frameTime: string | null
    patch: string | null
    blueWinProbability?: number | null
    blue: EsportsSide
    red: EsportsSide
}

export type EsportsGameEventType = 'kill' | 'multikill' | 'ace' | 'tower' | 'inhibitor' | 'dragon' | 'baron'

export interface EsportsEventPlayer {
    name: string
    champion: string
}

// Derived from consecutive feed frames, which carry counts but no events: a kill pairs the
// players whose kills rose with the enemies whose deaths rose in the same frame.
export interface EsportsGameEvent {
    id: number
    type: EsportsGameEventType
    side: 'blue' | 'red'
    gameSeconds: number
    killers?: EsportsEventPlayer[]
    victims?: EsportsEventPlayer[]
    isFirstBlood?: boolean
    multikill?: number
    dragon?: string
}

export interface EsportsGame {
    id: string
    number: number
    state: EsportsMatchState
    blueTeamId: string | null
    redTeamId: string | null
    vods: EsportsMedia[]
    snapshot: EsportsGameSnapshot | null
    events?: EsportsGameEvent[]
}

export interface EsportsMatch {
    matchId: string
    state: EsportsMatchState
    startTime: string | null
    blockName: string | null
    league: EsportsLeagueRef
    tournamentId: string | null
    bestOf: number
    teams: EsportsEventTeam[]
    games: EsportsGame[]
    streams: EsportsMedia[]
    updatedAt: string
}

export interface EsportsMinuteStats {
    kills: number
    towers: number
    dragons: number
}

export interface EsportsGoldPoint {
    minute: number
    blue: number
    red: number
    blueWinProbability?: number
    stats?: { blue: EsportsMinuteStats; red: EsportsMinuteStats }
}

export interface EsportsStandingRow {
    ordinal: number
    team: EsportsTeamRef
    record: EsportsRecord | null
}

export interface EsportsBracketMatch {
    id: string
    state: EsportsMatchState
    teams: EsportsEventTeam[]
}

export interface EsportsStandingSection {
    name: string
    rankings: EsportsStandingRow[]
    matches: EsportsBracketMatch[]
}

export interface EsportsStandingStage {
    name: string
    slug: string
    sections: EsportsStandingSection[]
}

export interface EsportsStandings {
    tournamentId: string
    stages: EsportsStandingStage[]
}

export interface EsportsTournament {
    id: string
    slug: string
    label: string
    startDate: string
    endDate: string
}

export interface EsportsLeagueTournaments {
    league: EsportsLeagueRef
    prosbaseSlugs: string[]
    tournaments: EsportsTournament[]
}

// The lolesports feed does not always mark a game's last frame "finished": some end on
// "in_game". A frame that has not advanced for this long is the final one regardless.
export const FEED_SETTLED_MS = 10 * 60_000
