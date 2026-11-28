export interface CursorMeta {
    freshness?: DataFreshness
    hasNextPage: boolean
    limit: number
    nextCursor: null | string
}

export interface CursorResponse<T> {
    data: T[]
    meta: CursorMeta
}

export interface DataFreshness {
    count?: null | number
    countLabel?: null | string
    patch?: null | string
    scope?: null | string
    updatedAt: null | string
}

export interface PageMeta {
    freshness?: DataFreshness
    hasNextPage: boolean
    hasPrevPage: boolean
    limit: number
    page: number
    total: number
    totalPages: number
}

export interface PaginatedResponse<T> {
    data: T[]
    meta: PageMeta
}

export interface RiotAccountResponse {
    gameName: string
    puuid: string
    tagLine: string
}

export interface RiotChallengerLeague {
    entries: {
        leaguePoints: number
        losses: number
        puuid: string
        rank: string
        summonerId?: string
        wins: number
    }[]
    leagueId: string
    queue: string
    tier: string
}

export interface RiotLeagueEntry {
    freshBlood: boolean
    hotStreak: boolean
    inactive: boolean
    leagueId: string
    leaguePoints: number
    losses: number
    queueType: string
    rank: string
    summonerId: string
    tier: string
    veteran: boolean
    wins: number
}

export interface RiotMatchParticipant {
    assists: number
    championId: number
    champLevel: number
    deaths: number
    doubleKills: number
    goldEarned: number
    item0: number
    item1: number
    item2: number
    item3: number
    item4: number
    item5: number
    item6: number
    kills: number
    pentaKills: number
    perks: {
        statPerks: {
            defense: number
            flex: number
            offense: number
        }
        styles: {
            description: string
            selections: {
                perk: number
            }[]
            style: number
        }[]
    }
    puuid: string
    quadraKills: number
    riotIdGameName: string
    riotIdTagline: string
    roleBoundItem?: number | undefined
    summoner1Casts: number
    summoner1Id: number
    summoner2Casts: number
    summoner2Id: number
    teamId: number
    teamPosition: string
    totalAllyJungleMinionsKilled: number
    totalDamageDealt: number
    totalDamageDealtToChampions: number
    totalDamageTaken: number
    totalEnemyJungleMinionsKilled: number
    totalMinionsKilled: number
    tripleKills: number
    visionScore: number
    wardsKilled: number
    wardsPlaced: number
    win: boolean
}

export interface RiotMatchResponse {
    info: {
        gameCreation: number
        gameDuration: number
        gameId: number
        gameMode: string
        gameStartTimestamp: number
        gameVersion: string
        participants: RiotMatchParticipant[]
        queueId: number
        teams: RiotMatchTeam[]
    }
    metadata: {
        dataVersion: string
        matchId: string
        participants: string[]
    }
}

export interface RiotMatchTeam {
    bans: {
        championId: number
        pickTurn: number
    }[]
    objectives: {
        baron: { kills: number }
        dragon: { kills: number }
        horde?: undefined | { kills: number }
        inhibitor: { kills: number }
        riftHerald: { kills: number }
        tower: { kills: number }
    }
    teamId: number
    win: boolean
}

export interface RiotMatchTimeline {
    info: {
        frameInterval: number
        frames: {
            events: RiotTimelineEvent[]
            timestamp: number
        }[]
        participants: {
            participantId: number
            puuid: string
        }[]
    }
    metadata: {
        matchId: string
        participants: string[]
    }
}

export interface RiotSummonerResponse {
    accountId: string
    id: string
    profileIconId: number
    puuid: string
    revisionDate: number
    summonerLevel: number
}

export interface RiotTimelineEvent {
    itemId?: number
    levelUpType?: string
    participantId?: number
    skillSlot?: number
    timestamp: number
    type: string
}
