import { useCallback, useEffect, useState } from 'react'
import { PlayerCard } from './player-card.tsx'
import { PollOverlay } from './poll-overlay.tsx'
import { fetchChampions, getLatestVersion } from '@prosbase/ui'

interface OverlayState {
    mode: 'idle' | 'poll' | 'spectating'
    poll?: any
    game?: any
    gameName?: string
    tagLine?: string
    region?: string
    apiUrl?: string
}

export function OverlayApp() {
    const [state, setState] = useState<OverlayState>({ mode: 'idle' })
    const [gameData, setGameData] = useState<any>(null)
    const [champions, setChampions] = useState<Record<string, any>>({})
    const [timer, setTimer] = useState(0)

    useEffect(() => {
        getLatestVersion()
        fetchChampions().then(setChampions)
    }, [])

    useEffect(() => {
        const read = () => {
            try {
                const raw = localStorage.getItem('prosbase:overlay')
                if (raw) setState(JSON.parse(raw))
            } catch { /* */ }
        }

        read()
        const interval = setInterval(read, 1000)
        return () => clearInterval(interval)
    }, [])

    const loadGame = useCallback(async (s: OverlayState) => {
        if (!s.apiUrl || !s.gameName || !s.tagLine || !s.region) return
        try {
            const res = await fetch(
                `${s.apiUrl}/api/live/check?region=${s.region}&gameName=${encodeURIComponent(s.gameName)}&tagLine=${encodeURIComponent(s.tagLine)}`,
            )
            if (!res.ok) return
            const game = await res.json()
            if (game) {
                setGameData(game)
                setTimer(game.gameLength + 120)
            }
        } catch { /* */ }
    }, [])

    useEffect(() => {
        if (state.mode !== 'spectating') {
            setGameData(null)
            return
        }

        loadGame(state)
        const interval = setInterval(() => loadGame(state), 30000)
        return () => clearInterval(interval)
    }, [state.mode, state.gameName, state.tagLine, loadGame])

    useEffect(() => {
        if (!gameData) return
        const interval = setInterval(() => setTimer((t) => t + 1), 1000)
        return () => clearInterval(interval)
    }, [gameData])

    if (state.mode === 'poll' && state.poll) {
        return <PollOverlay poll={state.poll} />
    }

    if (state.mode === 'idle' || !gameData) {
        return null
    }

    const blueTeam = gameData.participants?.filter((p: any) => p.teamId === 100) || []
    const redTeam = gameData.participants?.filter((p: any) => p.teamId === 200) || []
    const minutes = Math.floor(timer / 60)
    const seconds = timer % 60
    const platformId = (gameData.platformId || 'EUW').toUpperCase()

    return (
        <div className="w-full min-h-screen flex flex-col justify-end p-4">
            <div className="bg-[#121212]/90 backdrop-blur-sm rounded-2xl border border-[#212121] overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#212121]">
                    <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-white tracking-wider">
                            PROS<span className="text-[#AD5CFF]">BASE</span>
                        </span>
                        <span className="bg-[#AD5CFF] text-[10px] font-bold px-2.5 py-0.5 rounded-md text-white uppercase">
                            {platformId}
                        </span>
                        <span className="text-[10px] font-medium text-white/40 uppercase tracking-wider">
                            Ranked Solo/Duo
                        </span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#282828] px-3 py-1 rounded-lg">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        <span className="text-xs font-bold text-white tabular-nums">
                            {minutes}:{seconds.toString().padStart(2, '0')}
                        </span>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3 p-3">
                    <div className="space-y-1.5">
                        <div className="text-[10px] font-bold text-[#1061FF]/80 uppercase tracking-widest px-1 mb-2">Blue Side</div>
                        {blueTeam.map((p: any, i: number) => (
                            <PlayerCard key={p.puuid || i} participant={p} champions={champions} side="blue" />
                        ))}
                    </div>
                    <div className="space-y-1.5">
                        <div className="text-[10px] font-bold text-[#CD3E3E]/80 uppercase tracking-widest px-1 mb-2">Red Side</div>
                        {redTeam.map((p: any, i: number) => (
                            <PlayerCard key={p.puuid || i} participant={p} champions={champions} side="red" />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}
