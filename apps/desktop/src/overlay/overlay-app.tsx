import { useCallback, useEffect, useMemo, useState } from 'react'
import { PlayerCard } from './player-card.tsx'
import { PollOverlay } from './poll-overlay.tsx'
import { fetchChampions, getLatestVersion, COLORS } from '@prosbase/ui'

function getParams() {
    const params = new URLSearchParams(window.location.search)
    return {
        mode: params.get('mode') || 'live',
        region: params.get('region') || 'euw1',
        gameName: params.get('gameName') || '',
        tagLine: params.get('tagLine') || '',
        apiUrl: params.get('apiUrl') || 'http://localhost:3001',
    }
}

export function OverlayApp() {
    const [params] = useState(getParams)
    const [gameData, setGameData] = useState<any>(null)
    const [champions, setChampions] = useState<Record<string, any>>({})
    const [timer, setTimer] = useState(0)
    const [loading, setLoading] = useState(true)
    const [pollState, setPollState] = useState<any>(null)

    const loadGame = useCallback(async () => {
        try {
            const [game, champs] = await Promise.all([
                fetch(`${params.apiUrl}/api/live/check?region=${params.region}&gameName=${encodeURIComponent(params.gameName)}&tagLine=${encodeURIComponent(params.tagLine)}`)
                    .then((r) => r.ok ? r.json() : null)
                    .catch(() => null),
                fetchChampions(),
            ])
            setChampions(champs)
            if (game) {
                setGameData(game)
                setTimer(game.gameLength + 120)
            }
        } catch {
            /* */
        } finally {
            setLoading(false)
        }
    }, [params])

    useEffect(() => {
        getLatestVersion()
        if (params.mode === 'live' && params.gameName && params.tagLine) {
            loadGame()
            const interval = setInterval(loadGame, 30000)
            return () => clearInterval(interval)
        }
        setLoading(false)
    }, [params, loadGame])

    useEffect(() => {
        if (!gameData) return
        const interval = setInterval(() => setTimer((t) => t + 1), 1000)
        return () => clearInterval(interval)
    }, [gameData])

    useEffect(() => {
        const handler = (e: MessageEvent) => {
            if (e.data?.type === 'prosbase:poll') {
                setPollState(e.data.poll)
            }
            if (e.data?.type === 'prosbase:game') {
                setGameData(e.data.game)
                setChampions(e.data.champions || champions)
                setTimer(e.data.game?.gameLength ? e.data.game.gameLength + 120 : 0)
            }
        }
        window.addEventListener('message', handler)
        return () => window.removeEventListener('message', handler)
    }, [champions])

    if (params.mode === 'poll' || pollState) {
        return <PollOverlay poll={pollState} />
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center h-screen">
                <div className="w-5 h-5 border-2 border-[#AD5CFF] border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    if (!gameData) {
        return (
            <div className="flex items-center justify-center h-screen text-white/30 text-xs font-bold">
                <div className="text-center space-y-2">
                    <p className="font-bold text-white/60">PROSBASE Overlay</p>
                    <p>?mode=live&region=euw1&gameName=NAME&tagLine=TAG</p>
                </div>
            </div>
        )
    }

    const { blueTeam, redTeam } = (() => {
        if (!gameData?.participants) return { blueTeam: [], redTeam: [] }
        return {
            blueTeam: gameData.participants.filter((p: any) => p.teamId === 100),
            redTeam: gameData.participants.filter((p: any) => p.teamId === 200),
        }
    })()

    const minutes = Math.floor(timer / 60)
    const seconds = timer % 60
    const platformId = (gameData.platformId || params.region).toUpperCase()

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
