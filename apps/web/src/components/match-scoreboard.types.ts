import type { ReactNode } from 'react'

export interface ScoreboardPlayer {
    championId: number
    spell1Id: number
    spell2Id: number
    mainRuneId?: number
    subStyleId?: number
    gameName: string
    tagLine?: string | null
    champLevel?: number
    role?: string
    pro?: {
        name: string
        slug: string
        role: string
        photo?: string | null
    }
    rank?: {
        tier: string
        division?: string
        lp: number
        wins: number
        losses: number
    }
    kda?: {
        kills: number
        deaths: number
        assists: number
    }
    cs?: number
    damage?: number
    visionScore?: number
    wardsPlaced?: number
    wardsKilled?: number
    goldEarned?: number
    items?: number[]
    wardItem?: number
    roleBoundItem?: number
    isGhost?: boolean
}

export interface ScoreboardTeam {
    teamId: number
    win?: boolean
    durationSeconds?: number
    bans?: { championId: number }[]
    objectives?: {
        towerKills?: number
        dragonKills?: number
        baronKills?: number
        inhibitorKills?: number
        riftHeraldKills?: number
        voidMonsterKills?: number
    }
    players: ScoreboardPlayer[]
}

export interface MatchScoreboardProps {
    teams: ScoreboardTeam[]
    mode: 'live' | 'completed'
    champions: Record<string, any>
    runes: any[]
    header?: ReactNode
}
