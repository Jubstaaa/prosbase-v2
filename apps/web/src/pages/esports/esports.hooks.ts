import { useEffect, useRef } from 'react'
import { playChime } from '@/lib/esports.ts'
import type { EsportsGame } from '@prosbase/types'
import type { ChimeState, ObjectiveCounts } from './esports.types.ts'

const CHIMES = { baron: 196, dragon: 523, tower: 392, kill: 660 }

function objectiveCounts(game: EsportsGame): ObjectiveCounts | null {
    const snapshot = game.snapshot
    if (!snapshot?.hasStats) return null
    return {
        baron: snapshot.blue.barons + snapshot.red.barons,
        dragon: snapshot.blue.dragons.length + snapshot.red.dragons.length,
        tower: snapshot.blue.towers + snapshot.red.towers,
        kill: snapshot.blue.kills + snapshot.red.kills,
    }
}

// One chime per refresh for the biggest thing that happened since the last one, so a
// teamfight with a baron does not stack four sounds on top of each other.
export function useEventChime(game: EsportsGame | null, enabled: boolean) {
    const previous = useRef<ChimeState | null>(null)

    useEffect(() => {
        const counts = game && game.state === 'inProgress' ? objectiveCounts(game) : null
        if (!game || !counts) {
            previous.current = null
            return
        }

        const last = previous.current
        previous.current = { gameId: game.id, counts }
        if (!enabled || !last || last.gameId !== game.id) return

        const event = (['baron', 'dragon', 'tower', 'kill'] as const).find((key) => counts[key] > last.counts[key])
        if (event) playChime(CHIMES[event])
    }, [game, enabled])
}
