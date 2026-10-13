import { useEffect, useRef, useState } from 'react'
import { playSound } from '@/lib/esports.ts'
import type { EsportsGame, EsportsSide } from '@prosbase/types'
import { ESPORTS_SOUNDS_URL } from './esports.constants.ts'
import type { ChimeState, EsportsAnnouncement, ObjectiveCounts } from './esports.types.ts'

// The in-game spectator announcer, one line per objective and side.
const EVENTS = ['baron', 'dragon', 'inhibitor', 'tower', 'kill'] as const

function sideCounts(side: EsportsSide): ObjectiveCounts {
    return { baron: side.barons, dragon: side.dragons.length, inhibitor: side.inhibitors, tower: side.towers, kill: side.kills }
}

const ANNOUNCEMENT_MS = 5000

function detectEvent(last: ChimeState, next: ChimeState): Omit<EsportsAnnouncement, 'id'> | null {
    for (const event of EVENTS) {
        const side = (['blue', 'red'] as const).find((key) => next[key][event] > last[key][event])
        if (!side) continue
        return { event: event === 'kill' && last.blue.kill + last.red.kill === 0 ? 'firstBlood' : event, side }
    }
    return null
}

function soundFile({ event, side }: Omit<EsportsAnnouncement, 'id'>) {
    if (event === 'firstBlood') return 'first-blood'
    if (event === 'kill') return 'kill'
    return `${event}-${side}`
}

// The biggest thing that happened since the last refresh, announced once with the in-game
// spectator line, so a teamfight with a baron does not stack four lines on top of each other.
export function useLiveAnnouncement(game: EsportsGame | null, isEnabled: boolean, isSoundOn: boolean) {
    const previous = useRef<ChimeState | null>(null)

    const [announcement, setAnnouncement] = useState<EsportsAnnouncement | null>(null)

    useEffect(() => {
        const snapshot = game?.state === 'inProgress' && game.snapshot?.hasStats ? game.snapshot : null
        if (!game || !snapshot) {
            previous.current = null
            return
        }

        const last = previous.current
        const next = { gameId: game.id, blue: sideCounts(snapshot.blue), red: sideCounts(snapshot.red) }
        previous.current = next
        if (!isEnabled || !last || last.gameId !== game.id) return

        const detected = detectEvent(last, next)
        if (!detected) return
        setAnnouncement({ ...detected, id: Date.now() })
        if (isSoundOn) playSound(`${ESPORTS_SOUNDS_URL}/${soundFile(detected)}.mp3`)
    }, [game, isEnabled, isSoundOn])

    useEffect(() => {
        if (!announcement) return
        const timer = setTimeout(() => setAnnouncement(null), ANNOUNCEMENT_MS)
        return () => clearTimeout(timer)
    }, [announcement])

    return announcement
}
