export interface ProbuildDetail {
    gameDurationMinutes: null | number
    gameDurationSeconds: null | number
    gameVersion: null | string
    matchId: string
    teams: ProbuildDetailTeam[]
}

export interface ProbuildDetailPlayer extends ProbuildParticipant {
    gameName: null | string
    id: number
    playerSlug: null | string
    primaryPerk2: null | number
    primaryPerk3: null | number
    primaryPerk4: null | number
    runeDefense: null | number
    runeFlex: null | number
    runeOffense: null | number
    subPerk1: null | number
    subPerk2: null | number
    tagLine: null | string
    timeline: null | ProbuildTimeline
    totalDamageDealtToChampions: null | number
    visionScore: null | number
}

export interface ProbuildDetailTeam {
    objectives?: ProbuildTeamObjectives | undefined
    players: ProbuildDetailPlayer[]
    teamId: number
    win?: boolean | null | undefined
}

export interface ProbuildListRow<TDate = string> extends ProbuildParticipant {
    gameDurationMinutes: null | number
    gameDurationSeconds: null | number
    gameStartTime: null | TDate
    gameVersion: null | string
    matchId: string
    matchInfoId: number
    matchListId: number
    playerSlug: string
    region: string
    win: boolean | null
}

export interface ProbuildParticipant {
    assists: null | number
    championId: null | number
    champLevel: null | number
    deaths: null | number
    goldEarned: null | number
    item0: null | number
    item1: null | number
    item2: null | number
    item3: null | number
    item4: null | number
    item5: null | number
    item6: null | number
    kills: null | number
    playerPhoto: null | string
    primaryPerk1: null | number
    primaryStyle: null | number
    roleBoundItem: null | number
    rosterName: null | string
    subStyle: null | number
    summoner1Id: null | number
    summoner2Id: null | number
    teamId: null | number
    teamPosition: null | string
    totalAllyJungleMinionsKilled: null | number
    totalEnemyJungleMinionsKilled: null | number
    totalMinionsKilled: null | number
}

export interface ProbuildQuery {
    championId?: string
    cursor?: string
    limit?: number
    patch?: string
    playerSlug?: string
    rank?: string
    region?: string
    role?: string
}

export interface ProbuildTeamObjectives {
    ban1: null | number
    ban2: null | number
    ban3: null | number
    ban4: null | number
    ban5: null | number
    baronKills: null | number
    dragonKills: null | number
    inhibitorKills: null | number
    riftHeraldKills: null | number
    teamId: null | number
    towerKills: null | number
    voidMonsterKills: null | number
    win: boolean | null
}

export interface ProbuildTimeline {
    itemPurchases: { itemId: number; timestamp: number }[]
    skillLevelUps: { skillSlot: number; timestamp: number }[]
}
