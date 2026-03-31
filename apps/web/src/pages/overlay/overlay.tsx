import { useCallback, useEffect, useState } from 'react'
import { fetchChampions, getLatestVersion, getChampionImageUrl, getChampionName, getRankColor, formatRank, TEAM_COLORS } from '@prosbase/ui'

const API_URL = import.meta.env.VITE_API_URL || '/api'

interface OverlayState {
    mode: 'idle' | 'poll' | 'spectating'
    poll?: PollData
    gameName?: string
    tagLine?: string
    region?: string
}

interface PollData {
    status: 'idle' | 'active' | 'ended'
    options: Array<{ index: number; label: string; players: string[]; votes: number }>
    winner?: number
    timeLeft?: number
    totalVotes: number
}

function getOverlayKey(): string {
    return new URLSearchParams(window.location.search).get('key') || ''
}

export function OverlayPage() {
    const [key] = useState(getOverlayKey)
    const [authorized, setAuthorized] = useState(false)
    const [state, setState] = useState<OverlayState>({ mode: 'idle' })
    const [gameData, setGameData] = useState<any>(null)
    const [champions, setChampions] = useState<Record<string, any>>({})
    const [timer, setTimer] = useState(0)

    useEffect(() => {
        if (!key) return
        fetch(`${API_URL}/overlay/verify?key=${encodeURIComponent(key)}`)
            .then((r) => r.ok ? r.json() : null)
            .then((d) => { if (d?.valid) setAuthorized(true) })
            .catch(() => {})
    }, [key])

    useEffect(() => {
        if (!authorized) return
        getLatestVersion()
        fetchChampions().then(setChampions)
    }, [authorized])

    useEffect(() => {
        if (!authorized) return
        const poll = async () => {
            try {
                const res = await fetch(`${API_URL}/overlay/state?key=${encodeURIComponent(key)}`)
                if (res.ok) setState(await res.json())
            } catch { /* */ }
        }
        poll()
        const interval = setInterval(poll, 2000)
        return () => clearInterval(interval)
    }, [authorized, key])

    const loadGame = useCallback(async (s: OverlayState) => {
        if (!s.gameName || !s.tagLine || !s.region) return
        try {
            const res = await fetch(`${API_URL}/live/check?region=${s.region}&gameName=${encodeURIComponent(s.gameName)}&tagLine=${encodeURIComponent(s.tagLine)}`)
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

    if (!authorized) return null

    if (state.mode === 'poll' && state.poll && state.poll.status !== 'idle') {
        return <PollOverlay poll={state.poll} />
    }

    if (state.mode === 'idle' || !gameData) return null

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
                        <span className="text-xs font-black text-white tracking-wider">PROS<span className="text-brand-500">BASE</span></span>
                        <span className="bg-brand-500 text-[10px] font-bold px-2.5 py-0.5 rounded-md text-white uppercase">{platformId}</span>
                        <span className="text-[10px] font-medium text-white/40 uppercase tracking-wider">Ranked Solo/Duo</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#282828] px-3 py-1 rounded-lg">
                        <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        <span className="text-xs font-bold text-white tabular-nums">{minutes}:{seconds.toString().padStart(2, '0')}</span>
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-3 p-3">
                    <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-widest px-1 mb-2" style={{ color: `${TEAM_COLORS.blue}CC` }}>Blue Side</div>
                        {blueTeam.map((p: any, i: number) => (
                            <PlayerCard key={p.puuid || i} participant={p} champions={champions} side="blue" />
                        ))}
                    </div>
                    <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-widest px-1 mb-2" style={{ color: `${TEAM_COLORS.red}CC` }}>Red Side</div>
                        {redTeam.map((p: any, i: number) => (
                            <PlayerCard key={p.puuid || i} participant={p} champions={champions} side="red" />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

function PlayerCard({ participant, champions, side }: { participant: any; champions: Record<string, any>; side: 'blue' | 'red' }) {
    const champUrl = getChampionImageUrl(participant.championId, champions)
    const champName = getChampionName(participant.championId, champions)
    const player = participant.player
    const summoner = participant.summoner
    const displayName = player?.rosterName || summoner?.gameName || participant.riotId?.split('#')[0] || 'Unknown'
    const tier = summoner?.rank || 'UNRANKED'
    const lp = summoner?.leaguePoints || 0
    const rankColor = getRankColor(tier)
    const teamColor = side === 'blue' ? TEAM_COLORS.blue : TEAM_COLORS.red
    const flagUrl = player?.nationalities?.[0]?.code
        ? `https://flagsapi.com/${player.nationalities[0].code.toUpperCase()}/flat/24.png`
        : null

    return (
        <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl border" style={{ backgroundColor: `${teamColor}10`, borderColor: `${teamColor}30` }}>
            <div className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0 bg-white/5">
                {champUrl && <img src={champUrl} alt={champName} className="w-full h-full object-cover" />}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                    {flagUrl && <img src={flagUrl} alt="" className="w-4 h-3 rounded-[2px]" />}
                    <span className="text-[13px] font-bold text-white truncate">{displayName}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-[11px] font-semibold" style={{ color: rankColor }}>{formatRank(tier)}</span>
                    {tier !== 'UNRANKED' && <span className="text-[10px] text-white/40 font-medium">{lp} LP</span>}
                </div>
            </div>
            {player?.photo && (
                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-white/10">
                    <img src={player.photo} alt="" className="w-full h-full object-cover" />
                </div>
            )}
        </div>
    )
}

function PollOverlay({ poll }: { poll: PollData }) {
    const maxVotes = Math.max(...poll.options.map((o) => o.votes), 1)
    const isEnded = poll.status === 'ended'

    return (
        <div className="w-full min-h-screen flex flex-col justify-end p-4">
            <div className="bg-[#121212]/90 backdrop-blur-sm rounded-2xl border border-[#212121] overflow-hidden max-w-md">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#212121]">
                    <div className="flex items-center gap-3">
                        <span className="text-xs font-black text-white tracking-wider">PROS<span className="text-brand-500">BASE</span></span>
                        <span className="text-[10px] font-bold text-brand-500 uppercase tracking-wider">{isEnded ? 'Poll Results' : 'Vote Now!'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        {!isEnded && poll.timeLeft != null && <span className="text-xs font-bold text-white/60 tabular-nums">{poll.timeLeft}s</span>}
                        <span className="text-[10px] text-white/30 font-medium">{poll.totalVotes} votes</span>
                    </div>
                </div>
                <div className="p-3 space-y-2">
                    <p className="text-[10px] text-white/40 font-medium px-1 mb-1">Type <span className="text-brand-500 font-bold">!vote[number]</span> in chat (e.g. !vote1)</p>
                    {poll.options.map((option) => {
                        const pct = poll.totalVotes > 0 ? Math.round((option.votes / poll.totalVotes) * 100) : 0
                        const isWinner = isEnded && poll.winner === option.index
                        return (
                            <div key={option.index} className={`relative rounded-xl overflow-hidden border ${isWinner ? 'border-brand-500/60 bg-brand-500/10' : 'border-[#212121] bg-[#282828]/50'}`}>
                                <div className={`absolute inset-y-0 left-0 transition-all duration-500 ${isWinner ? 'bg-brand-500/20' : 'bg-white/[0.03]'}`} style={{ width: `${(option.votes / maxVotes) * 100}%` }} />
                                <div className="relative flex items-center justify-between px-3 py-2.5">
                                    <div className="flex items-center gap-2.5">
                                        <span className={`text-sm font-black ${isWinner ? 'text-brand-500' : 'text-white/30'}`}>{option.index}</span>
                                        <span className="text-xs font-bold text-white">{option.label}</span>
                                    </div>
                                    <span className={`text-[10px] font-bold tabular-nums ${isWinner ? 'text-brand-500' : 'text-white/30'}`}>{option.votes} ({pct}%)</span>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </div>
        </div>
    )
}
