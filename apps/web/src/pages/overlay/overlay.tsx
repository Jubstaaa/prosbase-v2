import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchChampions, getLatestVersion, getChampionImageUrl, getRankColor, formatRank, TEAM_COLORS, getPlayerImage } from '@prosbase/ui'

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
            if (game) setGameData(game)
        } catch { /* */ }
    }, [])

    useEffect(() => {
        if (state.mode !== 'spectating') {
            setGameData(null)
            return
        }
        loadGame(state)
        const interval = setInterval(() => loadGame(state), 15000)
        return () => clearInterval(interval)
    }, [state.mode, state.gameName, state.tagLine, loadGame])

    if (!authorized) return null
    if (state.mode === 'poll' && state.poll && state.poll.status !== 'idle') {
        return <PollView poll={state.poll} champions={champions} />
    }
    if (state.mode === 'idle' || !gameData) return null
    return <LiveGameView game={gameData} champions={champions} />
}

function PlayerRow({ player, champions }: { player: any; champions: Record<string, any> }) {
    const champUrl = getChampionImageUrl(player.championId, champions)
    const photo = getPlayerImage(player.photo)
    const flagUrl = player.nationalities?.[0]
        ? `https://flagsapi.com/${player.nationalities[0].toUpperCase()}/flat/64.png`
        : null
    const rankTier = player.rank?.split(' ')[0]?.toLowerCase() || 'unranked'
    const rankIcon = `https://cdn.prosbase.com/mini-ranks/${rankTier}.webp`

    return (
        <div className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]">
            <div className="flex gap-0.5 items-center shrink-0">
                {champUrl && <img src={champUrl} alt="" className="w-9 h-9 rounded-md" />}
                <img src={photo} alt="" className="w-9 h-9 rounded-md bg-[#0e0e0e] object-cover object-top" />
            </div>
            <div className="w-full flex items-center justify-between">
                <div className="flex flex-col justify-center items-start">
                    <div className="flex gap-1 items-center">
                        {flagUrl && <img src={flagUrl} className="w-4 h-2.5 rounded-[1px] object-cover" />}
                        <span className="text-[#fafafa] text-xs font-bold">{player.rosterName}</span>
                    </div>
                    <span className="text-[#fafafa] text-xs font-semibold opacity-70">
                        {player.gameName} <span className="font-normal">#{player.tagLine}</span>
                    </span>
                </div>
                <div className="flex items-center gap-1 w-16">
                    <img src={rankIcon} className="w-5 h-auto object-contain" />
                    <span className="text-[11px] text-[#fafafa] font-semibold">{player.leaguePoints} LP</span>
                </div>
            </div>
        </div>
    )
}

function LiveGameView({ game, champions }: { game: any; champions: Record<string, any> }) {
    const { blueTeam, redTeam } = useMemo(() => {
        if (!game?.participants) return { blueTeam: [], redTeam: [] }

        const mapParticipant = (p: any) => ({
            ...p,
            championId: p.championId,
            rosterName: p.player?.rosterName || p.summoner?.gameName || 'Unknown',
            gameName: p.summoner?.gameName || p.riotId?.split('#')[0] || '',
            tagLine: p.summoner?.tagLine || '',
            photo: p.player?.photo || null,
            nationalities: p.player?.nationalities?.map((n: any) => n.code || n) || [],
            rank: p.summoner?.rank || 'UNRANKED',
            leaguePoints: p.summoner?.leaguePoints || 0,
        })

        return {
            blueTeam: game.participants.filter((p: any) => p.teamId === 100).map(mapParticipant),
            redTeam: game.participants.filter((p: any) => p.teamId === 200).map(mapParticipant),
        }
    }, [game])

    const platform = (game.platformId || 'EUW').replace(/\d+$/, '').toUpperCase()

    return (
        <div className="w-full h-screen flex flex-col justify-end text-[#fafafa]" style={{ fontFamily: "'Public Sans', sans-serif", lineHeight: 1 }}>
            <div className="flex w-full h-[246px] border-y-4 border-[#8236E1] rounded-t-lg">
                <div className="w-[240px] bg-[#121212] rounded-tl-lg flex items-center justify-center border-r border-r-[#212121]">
                    <img src="https://cdn.prosbase.com/web/Logo_beta.svg" alt="" className="w-40 h-auto object-contain" />
                </div>

                <div className="flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 border-r border-r-[#212121] overflow-auto" style={{ scrollbarWidth: 'none' }}>
                    {blueTeam.filter((p: any) => p.player).length > 0
                        ? blueTeam.filter((p: any) => p.player).map((p: any, i: number) => (
                            <PlayerRow key={i} player={p} champions={champions} />
                        ))
                        : <div className="h-full flex items-center justify-center text-center">
                            <div className="w-[164px] text-sm">There aren't any known players on the <br /><span className="text-[#1061FF] font-bold">BLUE Team.</span></div>
                        </div>
                    }
                    <div className="w-full h-1 bg-[#1061FF] absolute top-full left-0" />
                </div>

                <div className="w-[695px] flex flex-col relative">
                    <div className="h-[26px] flex justify-center items-center gap-1 text-xs bg-[#121212] border-b border-b-[#212121] text-[#fafafa]/80">
                        Games are being played on <span className="text-[#A560FB] font-semibold">{platform}</span> server.
                    </div>
                    <div className="h-[224px] border-x-[11px] border-y-[16px] border-b-0 border-[#121212]" />
                    <div className="w-1/2 h-1 bg-[#1061FF] absolute top-full left-0" />
                    <div className="w-1/2 h-1 bg-[#CD3E3E] absolute top-full right-0" />
                </div>

                <div className="flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 border-l border-l-[#212121] overflow-auto" style={{ scrollbarWidth: 'none' }}>
                    {redTeam.filter((p: any) => p.player).length > 0
                        ? redTeam.filter((p: any) => p.player).map((p: any, i: number) => (
                            <PlayerRow key={i} player={p} champions={champions} />
                        ))
                        : <div className="h-full flex items-center justify-center text-center">
                            <div className="w-[164px] text-sm">There aren't any known players on the <br /><span className="text-[#CD3E3E] font-bold">RED Team.</span></div>
                        </div>
                    }
                    <div className="w-full h-1 bg-[#CD3E3E] absolute top-full left-0" />
                </div>

                <div className="w-[233px] flex flex-col border-l border-l-[#212121]">
                    <div className="w-full h-[17px] bg-[#121212] rounded-tr-lg" />
                    <div className="h-[233px] border-x-[12px] border-y-[10px] border-[#121212]" />
                </div>
            </div>
        </div>
    )
}

function PollView({ poll, champions }: { poll: PollData; champions: Record<string, any> }) {
    const maxVotes = Math.max(...poll.options.map((o) => o.votes), 0)
    const maxVoteIndex = poll.options.reduce((max, o) => o.votes > max.votes ? o : max, poll.options[0])?.index
    const isEnded = poll.status === 'ended'

    const chunked: PollData['options'][] = []
    for (let i = 0; i < poll.options.length; i += 2) {
        chunked.push(poll.options.slice(i, i + 2))
    }

    return (
        <div className="w-full h-screen flex flex-col justify-end text-[#fafafa]" style={{ fontFamily: "'Public Sans', sans-serif", lineHeight: 1 }}>
            <div className="grid min-h-[288px] border-t-4 border-[#8236E1] rounded-t-lg bg-[#121212] relative" style={{ gridTemplateColumns: '690px 690px', gap: '0 540px' }}>
                {chunked.map((chunk, ci) => (
                    <div key={ci} className="grid grid-cols-2 gap-2 p-3 pb-0 border-r border-r-[#212121]">
                        {chunk.map((match) => (
                            <div key={match.index} className="flex flex-col gap-2">
                                <div className="flex flex-col items-center justify-center gap-0.5 h-10 rounded-xl bg-[#8236E1] text-xs font-bold">
                                    <div className="flex gap-0.5 items-center">
                                        Match {match.index}
                                        <span>—</span>
                                        <div className="flex max-h-4 px-1 py-0.5 items-center justify-center gap-0.5 rounded-md bg-[#282828] text-[11px] font-medium">
                                            {match.players.length} Pro Players
                                        </div>
                                    </div>
                                </div>
                                <div className="h-[216px] max-h-[216px] flex flex-col overflow-auto gap-1" style={{ scrollbarWidth: 'none' }}>
                                    {match.players.map((name, pi) => (
                                        <div key={pi} className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]">
                                            <div className="w-full flex items-center justify-between px-2">
                                                <span className="text-[#fafafa] text-xs font-bold">{name}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                ))}

                <div className="max-w-[516px] absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 flex flex-col items-center justify-center gap-5">
                    <div className="flex flex-col items-center gap-4">
                        <img src="https://cdn.prosbase.com/web/Logo.svg" alt="" className="w-auto h-10 object-contain" />
                        <div className="text-[13px] text-[#fafafa]/80">
                            Games are being played on <span className="text-[#A560FB] font-semibold">EUW</span> server.
                        </div>
                    </div>
                    <div className="flex flex-col items-center gap-4">
                        <div className="flex flex-col items-center gap-2 text-center">
                            <span className="text-xl font-semibold uppercase">
                                {isEnded && poll.winner
                                    ? `Match ${poll.winner} has been selected.`
                                    : 'Voting has Started!'}
                            </span>
                            <span className="text-xs text-[#fafafa]/80">
                                {isEnded && poll.winner
                                    ? 'Please wait while the match is loading.'
                                    : <>You can vote by writing the <span className="text-sm text-[#A560FB] font-bold">!vote[number]</span> of the match you would like to watch in the chat. <br /> Do not forget the exclamation mark before the number! :)</>}
                            </span>
                        </div>
                        <div className="flex gap-3 flex-wrap">
                            {poll.options.map((opt) => (
                                <div key={opt.index} className="flex flex-col items-center gap-2 text-[13px] font-semibold tracking-tight">
                                    Match {opt.index}
                                    <div className={`flex items-center justify-center px-[18px] h-8 rounded-lg text-sm font-medium ${
                                        maxVoteIndex === opt.index ? 'bg-[#8236E1]' : 'bg-[#282828]'
                                    }`}>
                                        {opt.votes}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
