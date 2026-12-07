import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { useDdragonVersion } from '@/lib/lol/use-ddragon.ts'

import { LiveGameView } from './live-game-view.tsx'
import { NO_CHAMPIONS } from './overlay-types.ts'
import {
    getSpectateTarget,
    overlayChampionsQuery,
    overlayGameQuery,
    overlayKeyQuery,
    overlayStateQuery,
} from './overlay.queries.ts'
import { PollView } from './poll-view.tsx'

export function OverlayPage() {
    const [key] = useState(getOverlayKey)
    const authorized = useQuery(overlayKeyQuery(key)).data?.valid === true
    const { data: champions = NO_CHAMPIONS } = useQuery(
        overlayChampionsQuery(useDdragonVersion(), authorized)
    )
    const { data: state } = useQuery(overlayStateQuery(key, authorized))
    const spectateTarget = state ? getSpectateTarget(state) : null
    const { data: game } = useQuery(overlayGameQuery(spectateTarget))

    useEffect(() => {
        document.body.classList.add('overlay-mode')
        const els = document.querySelectorAll<HTMLElement>(
            'main, #root > div, main > div'
        )
        els.forEach(el => {
            el.style.setProperty('background', 'transparent', 'important')
            el.style.setProperty('min-height', '0', 'important')
        })
        return () => {
            document.body.classList.remove('overlay-mode')
            els.forEach(el => {
                el.style.removeProperty('background')
                el.style.removeProperty('min-height')
            })
        }
    }, [])

    if (!authorized || !state) return null
    if (state.mode === 'poll' && state.poll.status !== 'idle') {
        return (
            <PollView
                champions={champions}
                games={state.activeGames ?? []}
                poll={state.poll}
            />
        )
    }
    if (!spectateTarget || !game) return null
    return <LiveGameView champions={champions} game={game} />
}

function getOverlayKey(): string {
    return new URLSearchParams(window.location.search).get('key') || ''
}
