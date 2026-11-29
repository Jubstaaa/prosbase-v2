import type { EsportsGame, EsportsGameEvent } from '@prosbase/shared/esports'

import { useEffect, useRef, useState } from 'react'

import { playSound } from '@/features/esports/esports.ts'

import {
    eventSound,
    eventWeight,
} from '../../features/esports/esports.utils.ts'

const ESPORTS_SOUNDS_URL =
    'https://prosbasev2.fra1.digitaloceanspaces.com/system/sounds/esports'
const ANNOUNCEMENT_MS = 5000

interface EsportsSeenEvents {
    gameId: string
    lastId: number
}

export function useLiveAnnouncement(
    game: EsportsGame | null,
    isEnabled: boolean,
    isSoundOn: boolean
) {
    const seen = useRef<EsportsSeenEvents | null>(null)

    const [announcement, setAnnouncement] = useState<EsportsGameEvent | null>(
        null
    )

    useEffect(() => {
        if (game?.state !== 'inProgress') {
            seen.current = null
            return
        }

        const events = game.events ?? []
        const previous = seen.current
        seen.current = {
            gameId: game.id,
            lastId: Math.max(
                previous?.gameId === game.id ? previous.lastId : 0,
                events.at(-1)?.id ?? 0
            ),
        }
        if (!isEnabled || previous?.gameId !== game.id) return

        const fresh = events.filter(event => event.id > previous.lastId)
        if (fresh.length === 0) return
        const top = fresh.reduce((best, event) =>
            eventWeight(event) >= eventWeight(best) ? event : best
        )
        setAnnouncement(top)
        if (isSoundOn) playSound(`${ESPORTS_SOUNDS_URL}/${eventSound(top)}.mp3`)
    }, [game, isEnabled, isSoundOn])

    useEffect(() => {
        if (!announcement) return
        const timer = setTimeout(() => {
            setAnnouncement(null)
        }, ANNOUNCEMENT_MS)
        return () => {
            clearTimeout(timer)
        }
    }, [announcement])

    return announcement
}
