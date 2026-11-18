export interface ProbuildQuery {
    championId?: string
    playerSlug?: string
    rank?: string
    role?: string
    region?: string
    patch?: string
    cursor?: string
    limit?: number
}

export interface ProbuildFilters extends Omit<ProbuildQuery, 'championId'> {
    championId?: number
}

export interface ProbuildParticipant {
    championId: number | null
    champLevel: number | null
    teamId: number | null
    teamPosition: string | null
    kills: number | null
    deaths: number | null
    assists: number | null
    totalMinionsKilled: number | null
    totalAllyJungleMinionsKilled: number | null
    totalEnemyJungleMinionsKilled: number | null
    goldEarned: number | null
    item0: number | null
    item1: number | null
    item2: number | null
    item3: number | null
    item4: number | null
    item5: number | null
    item6: number | null
    roleBoundItem: number | null
    summoner1Id: number | null
    summoner2Id: number | null
    primaryStyle: number | null
    primaryPerk1: number | null
    subStyle: number | null
    rosterName: string | null
    playerPhoto: string | null
}

// TDate is how timestamps are represented: Date inside the API, an ISO string once the
// response has been through JSON, which is the default every client sees.
export interface ProbuildListRow<TDate = string> extends ProbuildParticipant {
    matchId: string
    matchListId: number
    matchInfoId: number
    gameDurationMinutes: number | null
    gameDurationSeconds: number | null
    gameStartTime: TDate | null
    gameVersion: string | null
    playerSlug: string
    region: string
    win: boolean | null
}

export interface ProbuildTimeline {
    itemPurchases: { itemId: number; timestamp: number }[]
    skillLevelUps: { skillSlot: number; timestamp: number }[]
}

export interface ProbuildDetailPlayer extends ProbuildParticipant {
    id: number
    totalDamageDealtToChampions: number | null
    visionScore: number | null
    primaryPerk2: number | null
    primaryPerk3: number | null
    primaryPerk4: number | null
    subPerk1: number | null
    subPerk2: number | null
    runeOffense: number | null
    runeFlex: number | null
    runeDefense: number | null
    gameName: string | null
    tagLine: string | null
    playerSlug: string | null
    timeline: ProbuildTimeline | null
}

export interface ProbuildTeamObjectives {
    teamId: number | null
    win: boolean | null
    baronKills: number | null
    towerKills: number | null
    dragonKills: number | null
    inhibitorKills: number | null
    riftHeraldKills: number | null
    voidMonsterKills: number | null
    ban1: number | null
    ban2: number | null
    ban3: number | null
    ban4: number | null
    ban5: number | null
}

export interface ProbuildDetailTeam {
    teamId: number
    win?: boolean | null
    objectives?: ProbuildTeamObjectives
    players: ProbuildDetailPlayer[]
}

export interface ProbuildDetail {
    matchId: string
    gameDurationMinutes: number | null
    gameDurationSeconds: number | null
    gameVersion: string | null
    teams: ProbuildDetailTeam[]
}
