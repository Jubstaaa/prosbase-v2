export interface MatchList {
    id: number
    matchId: string
    region: string
    queueId: number | null
    isFetchedMatchInfo: boolean
    isFetchedMatchTimeline: boolean
    gameStartTime: Date | null
    gameDurationMinutes: number | null
    gameDurationSeconds: number | null
    gameVersion: string | null
    createdAt: Date | null
    updatedAt: Date | null
}

export interface MatchInfo {
    id: number
    gameName: string | null
    tagLine: string | null
    champLevel: number | null
    item0: number | null
    item1: number | null
    item2: number | null
    item3: number | null
    item4: number | null
    item5: number | null
    item6: number | null
    roleBoundItem: number | null
    teamPosition: string | null
    doubleKills: number | null
    pentaKills: number | null
    quadraKills: number | null
    tripleKills: number | null
    deaths: number | null
    kills: number | null
    assists: number | null
    goldEarned: number | null
    totalMinionsKilled: number | null
    totalAllyJungleMinionsKilled: number | null
    totalEnemyJungleMinionsKilled: number | null
    totalDamageDealt: number | null
    totalDamageDealtToChampions: number | null
    totalDamageTaken: number | null
    wardsKilled: number | null
    wardsPlaced: number | null
    runeDefense: number | null
    runeFlex: number | null
    runeOffense: number | null
    primaryStyle: number | null
    primaryPerk1: number | null
    primaryPerk2: number | null
    primaryPerk3: number | null
    primaryPerk4: number | null
    subStyle: number | null
    subPerk1: number | null
    subPerk2: number | null
    summoner1Casts: number | null
    summoner2Casts: number | null
    summoner1Id: number | null
    summoner2Id: number | null
    kda: number | null
    goldPerMinute: number | null
    damagePerMinute: number | null
    matchListId: number | null
    summonerId: number | null
    championId: number | null
    teamId: number | null
    visionScore: number | null
    createdAt: Date | null
    updatedAt: Date | null
}

export interface TeamMatchInfo {
    id: number
    teamId: number | null
    matchListId: number | null
    baronKills: number | null
    inhibitorKills: number | null
    towerKills: number | null
    dragonKills: number | null
    win: boolean | null
    ban1: number | null
    ban2: number | null
    ban3: number | null
    ban4: number | null
    ban5: number | null
    riftHeraldKills: number | null
    voidMonsterKills: number | null
}

export interface MatchTimelineEvent {
    matchId: string
    matchListId: number
    matchInfoId: number
    patch: string
    events: {
        itemPurchases: Array<{
            itemId: number
            timestamp: number
        }>
        skillLevelUps: Array<{
            skillSlot: number
            timestamp: number
        }>
    }
    createdAt: Date
}
