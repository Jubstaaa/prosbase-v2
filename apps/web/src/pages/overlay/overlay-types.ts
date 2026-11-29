import type { OverlayProPlayer } from '@prosbase/shared/esports'

import type { DdragonChampion } from '@/lib/lol/ddragon.ts'

export type Champions = Record<string, DdragonChampion>

export const NO_CHAMPIONS: Champions = {}

export type PlayerCard = Pick<
    OverlayProPlayer,
    | 'championId'
    | 'gameName'
    | 'leaguePoints'
    | 'nationalities'
    | 'photo'
    | 'rank'
    | 'rosterName'
    | 'tagLine'
>
