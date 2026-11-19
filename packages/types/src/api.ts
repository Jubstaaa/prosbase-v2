export interface PageMeta {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNextPage: boolean
    hasPrevPage: boolean
    freshness?: DataFreshness
}

export interface PaginatedResponse<T> {
    data: T[]
    meta: PageMeta
}

export interface CursorMeta {
    limit: number
    hasNextPage: boolean
    nextCursor: string | null
    freshness?: DataFreshness
}

export interface CursorResponse<T> {
    data: T[]
    meta: CursorMeta
}

// Attached to list responses under `meta.freshness` so a page can state how current its
// data is and what it covers, e.g. "Updated 4m ago · Patch 26.15 · EUW · 38 matches".
export interface DataFreshness {
    updatedAt: string | null
    patch?: string | null
    scope?: string | null
    count?: number | null
    countLabel?: string | null
}

export interface RiotAccountResponse {
    puuid: string
    gameName: string
    tagLine: string
}

export interface RiotSummonerResponse {
    id: string
    accountId: string
    puuid: string
    profileIconId: number
    revisionDate: number
    summonerLevel: number
}

export interface RiotLeagueEntry {
    leagueId: string
    summonerId: string
    queueType: string
    tier: string
    rank: string
    leaguePoints: number
    wins: number
    losses: number
    veteran: boolean
    inactive: boolean
    freshBlood: boolean
    hotStreak: boolean
}

export interface RiotActiveGame {
    gameId: number
    mapId: number
    gameMode: string
    gameType: string
    gameQueueConfigId: number
    participants: RiotActiveGameParticipant[]
    bannedChampions: RiotBannedChampion[]
    observers: {
        encryptionKey: string
    }
    platformId: string
    gameStartTime: number
    gameLength: number
}

export interface RiotBannedChampion {
    championId: number
    teamId: number
    pickTurn: number
}

export interface RiotActiveGameParticipant {
    puuid: string
    teamId: number
    championId: number
    profileIconId: number
    summonerId: string
    riotId: string
    gameCustomizationObjects: unknown[]
    perks: {
        perkIds: number[]
        perkStyle: number
        perkSubStyle: number
    }
    spell1Id: number
    spell2Id: number
}

export interface RiotMatchResponse {
    metadata: {
        dataVersion: string
        matchId: string
        participants: string[]
    }
    info: {
        gameCreation: number
        gameDuration: number
        gameId: number
        gameMode: string
        gameStartTimestamp: number
        gameVersion: string
        queueId: number
        participants: RiotMatchParticipant[]
        teams: RiotMatchTeam[]
    }
}

export interface RiotMatchParticipant {
    puuid: string
    riotIdGameName: string
    riotIdTagline: string
    championId: number
    champLevel: number
    teamId: number
    teamPosition: string
    kills: number
    deaths: number
    assists: number
    item0: number
    item1: number
    item2: number
    item3: number
    item4: number
    item5: number
    item6: number
    roleBoundItem?: number
    goldEarned: number
    totalMinionsKilled: number
    totalAllyJungleMinionsKilled: number
    totalEnemyJungleMinionsKilled: number
    totalDamageDealt: number
    totalDamageDealtToChampions: number
    totalDamageTaken: number
    wardsKilled: number
    wardsPlaced: number
    visionScore: number
    doubleKills: number
    tripleKills: number
    quadraKills: number
    pentaKills: number
    summoner1Casts: number
    summoner2Casts: number
    summoner1Id: number
    summoner2Id: number
    perks: {
        statPerks: {
            defense: number
            flex: number
            offense: number
        }
        styles: Array<{
            description: string
            style: number
            selections: Array<{
                perk: number
            }>
        }>
    }
    win: boolean
}

export interface RiotMatchTeam {
    teamId: number
    win: boolean
    bans: Array<{
        championId: number
        pickTurn: number
    }>
    objectives: {
        baron: { kills: number }
        dragon: { kills: number }
        inhibitor: { kills: number }
        riftHerald: { kills: number }
        tower: { kills: number }
        horde?: { kills: number }
    }
}

export interface RiotMatchTimeline {
    metadata: {
        matchId: string
        participants: string[]
    }
    info: {
        frameInterval: number
        participants: Array<{
            participantId: number
            puuid: string
        }>
        frames: Array<{
            events: RiotTimelineEvent[]
            timestamp: number
        }>
    }
}

export interface RiotTimelineEvent {
    type: string
    timestamp: number
    participantId?: number
    itemId?: number
    skillSlot?: number
    levelUpType?: string
}

export interface RiotChallengerLeague {
    tier: string
    leagueId: string
    queue: string
    entries: Array<{
        puuid: string
        summonerId?: string
        leaguePoints: number
        rank: string
        wins: number
        losses: number
    }>
}
