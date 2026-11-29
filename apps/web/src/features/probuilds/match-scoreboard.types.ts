import type { ReactNode } from 'react'

import type { DdragonChampion, DdragonRuneTree } from '@/lib/lol/ddragon.ts'

export interface MatchScoreboardProps {
    champions: Map<number, DdragonChampion> | undefined
    header?: ReactNode | undefined
    mode: 'completed' | 'live'
    runes: DdragonRuneTree[]
    teams: ScoreboardTeam[]
}

export interface ScoreboardPlayer {
    championId: number
    champLevel?: number | undefined
    cs?: number | undefined
    damage?: number | undefined
    gameName: string
    goldEarned?: number | undefined
    isGhost?: boolean | undefined
    items?: number[] | undefined
    kda?:
        | undefined
        | {
              assists: number
              deaths: number
              kills: number
          }
    mainRuneId?: number | undefined
    pro?:
        | undefined
        | {
              name: string
              photo?: null | string | undefined
              role: null | string
              slug: string
          }
    rank?:
        | undefined
        | {
              division?: string | undefined
              losses: number
              lp: number
              tier: string
              wins: number
          }
    role?: null | string | undefined
    roleBoundItem?: number | undefined
    spell1Id: number
    spell2Id: number
    subStyleId?: number | undefined
    tagLine?: null | string | undefined
    visionScore?: number | undefined
    wardItem?: number | undefined
    wardsKilled?: number | undefined
    wardsPlaced?: number | undefined
}

export interface ScoreboardTeam {
    bans?: undefined | { championId: number }[]
    durationSeconds?: number | undefined
    objectives?:
        | undefined
        | {
              baronKills?: null | number | undefined
              dragonKills?: null | number | undefined
              inhibitorKills?: null | number | undefined
              riftHeraldKills?: null | number | undefined
              towerKills?: null | number | undefined
              voidMonsterKills?: null | number | undefined
          }
    players: ScoreboardPlayer[]
    teamId: number
    win?: boolean | null | undefined
}
