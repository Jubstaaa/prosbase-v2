import type { ReactNode } from 'react'
import type { DdragonChampion, DdragonRuneTree } from '@/lib/ddragon.ts'

export interface ScoreboardPlayer {
    championId: number
    spell1Id: number
    spell2Id: number
    mainRuneId?: number
    subStyleId?: number
    gameName: string
    tagLine?: string | null
    champLevel?: number
    role?: string | null
    pro?: {
        name: string
        slug: string
        role: string | null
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
    win?: boolean | null
    durationSeconds?: number
    bans?: { championId: number }[]
    objectives?: {
        towerKills?: number | null
        dragonKills?: number | null
        baronKills?: number | null
        inhibitorKills?: number | null
        riftHeraldKills?: number | null
        voidMonsterKills?: number | null
    }
    players: ScoreboardPlayer[]
}

export interface MatchScoreboardProps {
    teams: ScoreboardTeam[]
    mode: 'live' | 'completed'
    /** By numeric champion key; undefined while Data Dragon loads. */
    champions: Map<number, DdragonChampion> | undefined
    runes: DdragonRuneTree[]
    header?: ReactNode
}
