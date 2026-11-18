// Upstream payload shapes, trimmed to the fields the normalizers read. Everything is
// optional because the feed omits fields freely (TBD teams, pre-game frames, old seasons).

export interface RawMedia {
    provider?: string
    parameter?: string
    locale?: string
}

export interface RawEventTeam {
    id?: string
    name?: string
    code?: string
    image?: string
    result?: { outcome?: string | null; gameWins?: number } | null
    record?: { wins?: number; losses?: number } | null
}

export interface RawLeague {
    id?: string
    slug?: string
    name?: string
    image?: string
}

export interface RawLeaguesResponse {
    data?: { leagues?: RawLeague[] }
}

export interface RawScheduleEvent {
    startTime?: string
    state?: string
    type?: string
    blockName?: string | null
    league?: RawLeague
    match?: {
        id?: string
        teams?: RawEventTeam[]
        strategy?: { count?: number }
    }
    streams?: RawMedia[]
}

export interface RawScheduleResponse {
    data?: {
        schedule?: {
            pages?: { older?: string | null; newer?: string | null }
            events?: RawScheduleEvent[]
        }
    }
}

export interface RawGame {
    id?: string
    number?: number
    state?: string
    teams?: { id?: string; side?: string }[]
    vods?: RawMedia[]
}

export interface RawEventDetailsResponse {
    data?: {
        event?: {
            id?: string
            type?: string
            blockName?: string | null
            league?: RawLeague
            tournament?: { id?: string }
            streams?: RawMedia[]
            match?: {
                teams?: RawEventTeam[]
                strategy?: { count?: number }
                games?: RawGame[]
            }
        }
    }
}

export interface RawParticipantMetadata {
    participantId?: number
    esportsPlayerId?: string
    summonerName?: string
    championId?: string
    role?: string
}

export interface RawTeamMetadata {
    esportsTeamId?: string
    participantMetadata?: RawParticipantMetadata[]
}

export interface RawWindowParticipant {
    participantId?: number
    totalGold?: number
    level?: number
    kills?: number
    deaths?: number
    assists?: number
    creepScore?: number
    currentHealth?: number
    maxHealth?: number
}

export interface RawWindowTeam {
    totalGold?: number
    inhibitors?: number
    towers?: number
    barons?: number
    totalKills?: number
    dragons?: string[]
    participants?: RawWindowParticipant[]
}

export interface RawWindowFrame {
    rfc460Timestamp?: string
    gameState?: string
    blueTeam?: RawWindowTeam
    redTeam?: RawWindowTeam
}

export interface RawWindow {
    esportsGameId?: string
    gameMetadata?: {
        patchVersion?: string
        blueTeamMetadata?: RawTeamMetadata
        redTeamMetadata?: RawTeamMetadata
    }
    frames?: RawWindowFrame[]
}

export interface RawDetailsParticipant {
    participantId?: number
    level?: number
    kills?: number
    deaths?: number
    assists?: number
    creepScore?: number
    totalGoldEarned?: number
    items?: number[]
    killParticipation?: number
    championDamageShare?: number
    wardsPlaced?: number
}

export interface RawDetails {
    frames?: { rfc460Timestamp?: string; participants?: RawDetailsParticipant[] }[]
}

export interface RawTournamentsResponse {
    data?: {
        leagues?: {
            tournaments?: { id?: string; slug?: string; startDate?: string; endDate?: string }[]
        }[]
    }
}

export interface RawStandingsResponse {
    data?: {
        standings?: {
            stages?: {
                name?: string
                slug?: string
                sections?: {
                    name?: string
                    matches?: { id?: string; state?: string; teams?: RawEventTeam[] }[]
                    rankings?: { ordinal?: number; teams?: RawEventTeam[] }[]
                }[]
            }[]
        }[]
    }
}
