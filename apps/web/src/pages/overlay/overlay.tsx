import { useEffect, useMemo, useRef, useState } from 'react'
import { CDN_URL } from '@prosbase/ui'
import { ApiError, api, request } from '@/lib/api.ts'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import type { DdragonChampion } from '@/lib/ddragon.ts'
import { getPlayerImage } from '@/lib/utils.ts'

const STATE_POLL_MS = 2000
const STATE_POLL_MAX_MS = 30000
const GAME_POLL_MS = 15000

type Champions = Record<string, DdragonChampion>

interface OverlayState {
    mode: 'idle' | 'poll' | 'spectating'
    poll?: PollData
    activeGames?: ActiveGame[]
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

interface ActiveGame {
    gameId: number
    platformId: string
    gameLength: number
    proPlayers: Array<{
        rosterName: string
        slug: string
        photo: string | null
        nationalities: string[]
        championId: number
        gameName: string
        tagLine: string
        rank: string | null
        leaguePoints: number | null
    }>
}

function getOverlayKey(): string {
    return new URLSearchParams(window.location.search).get('key') || ''
}

function getChampionImageUrl(championId: number, champions: Champions): string {
    const champion = Object.values(champions).find((entry) => Number(entry.key) === championId)
    return champion ? getChampionIcon(champion.image.full) : ''
}

export function OverlayPage() {
    const [key] = useState(getOverlayKey)
    const [authorized, setAuthorized] = useState(false)
    const [state, setState] = useState<OverlayState>({ mode: 'idle' })
    const [gameData, setGameData] = useState<any>(null)
    const [champions, setChampions] = useState<Champions>({})
    const { mode, gameName, tagLine, region } = state

    useEffect(() => {
        if (!key) return
        request<{ valid: boolean }>(`/overlay/verify?key=${encodeURIComponent(key)}`, { cache: 'no-store' })
            .then((result) => { if (result.valid) setAuthorized(true) })
            .catch((error) => console.warn('Overlay key verification failed', error))
    }, [key])

    useEffect(() => {
        document.body.classList.add('overlay-mode')
        const els = document.querySelectorAll<HTMLElement>('main, #root > div, main > div')
        els.forEach((el) => {
            el.style.setProperty('background', 'transparent', 'important')
            el.style.setProperty('min-height', '0', 'important')
        })
        return () => {
            document.body.classList.remove('overlay-mode')
            els.forEach((el) => {
                el.style.removeProperty('background')
                el.style.removeProperty('min-height')
            })
        }
    }, [])

    useEffect(() => {
        if (!authorized) return
        fetchChampions()
            .then(setChampions)
            .catch((error) => console.warn('Overlay champion data failed to load', error))
    }, [authorized])

    useEffect(() => {
        if (!authorized) return

        let cancelled = false
        let failures = 0
        let timer: ReturnType<typeof setTimeout> | undefined

        const poll = async () => {
            try {
                const next = await request<OverlayState>(`/overlay/state?key=${encodeURIComponent(key)}`, { cache: 'no-store' })
                if (cancelled) return
                failures = 0
                setState(next)
            } catch (error) {
                failures += 1
                console.warn(`Overlay state poll failed (${failures} in a row)`, error)
            }

            if (!cancelled) timer = setTimeout(poll, Math.min(STATE_POLL_MS * 2 ** failures, STATE_POLL_MAX_MS))
        }

        poll()

        return () => {
            cancelled = true
            clearTimeout(timer)
        }
    }, [authorized, key])

    useEffect(() => {
        if (mode !== 'spectating') {
            setGameData(null)
            return
        }
        if (!gameName || !tagLine || !region) return

        let cancelled = false

        const loadGame = async () => {
            try {
                const game = await api.liveGame(region, gameName, tagLine)
                if (game && !cancelled) setGameData(game)
            } catch (error) {
                if (!(error instanceof ApiError && error.status === 404)) console.warn('Overlay live game check failed', error)
            }
        }

        loadGame()
        const interval = setInterval(loadGame, GAME_POLL_MS)

        return () => {
            cancelled = true
            clearInterval(interval)
        }
    }, [mode, gameName, tagLine, region])

    if (!authorized) return null
    if (state.mode === 'poll' && state.poll && state.poll.status !== 'idle') {
        return <PollView poll={state.poll} games={state.activeGames ?? []} champions={champions} />
    }
    if (state.mode === 'idle' || !gameData) return null
    return <LiveGameView game={gameData} champions={champions} />
}

function PlayerRow({ player, champions }: { player: any; champions: Champions }) {
    const champUrl = getChampionImageUrl(player.championId, champions)
    const photo = getPlayerImage(player.photo)
    const flagUrl = player.nationalities?.[0]
        ? `https://flagsapi.com/${(typeof player.nationalities[0] === 'string' ? player.nationalities[0] : player.nationalities[0]?.code || '').toUpperCase()}/flat/64.png`
        : null
    const rankTier = player.rank?.split(' ')[0]?.toLowerCase() || 'unranked'
    const rankIcon = `${CDN_URL}/mini-ranks/${rankTier}.webp`

    return (
        <div className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]" >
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

function AutoScrollList({ children }: { children: React.ReactNode }) {
    const ref = useRef<HTMLDivElement>(null)

    // Runs once on mount, never on data changes. Keying this on `children` restarted the
    // animation on every render, and the overlay polls every 2s against a 5s scroll — so it
    // reset before finishing and the players below the fold were never shown.
    // The loop re-reads scrollHeight each frame instead, so a roster that grows or shrinks
    // is picked up without interrupting the motion.
    useEffect(() => {
        const el = ref.current
        if (!el) return

        const SCROLL_MS = 5000
        const HOLD_MS = 2000

        function easeInOutQuad(t: number, b: number, c: number, d: number) {
            t /= d / 2
            if (t < 1) return (c / 2) * t * t + b
            t--
            return (-c / 2) * (t * (t - 2) - 1) + b
        }

        let raf: number
        let phaseStart = Date.now()
        let phase: 'down' | 'holdBottom' | 'up' | 'holdTop' = 'down'

        function tick() {
            const max = el!.scrollHeight - el!.clientHeight
            const elapsed = Date.now() - phaseStart

            // Everything fits: park at the top and keep watching in case the list grows.
            if (max <= 0) {
                el!.scrollTop = 0
                phase = 'down'
                phaseStart = Date.now()
                raf = requestAnimationFrame(tick)
                return
            }

            if (phase === 'down' || phase === 'up') {
                const goingDown = phase === 'down'
                const progress = Math.min(elapsed, SCROLL_MS)
                el!.scrollTop = goingDown
                    ? easeInOutQuad(progress, 0, max, SCROLL_MS)
                    : easeInOutQuad(progress, max, -max, SCROLL_MS)

                if (elapsed >= SCROLL_MS) {
                    phase = goingDown ? 'holdBottom' : 'holdTop'
                    phaseStart = Date.now()
                }
            } else if (elapsed >= HOLD_MS) {
                phase = phase === 'holdBottom' ? 'up' : 'down'
                phaseStart = Date.now()
            }

            raf = requestAnimationFrame(tick)
        }

        raf = requestAnimationFrame(tick)
        return () => cancelAnimationFrame(raf)
    }, [])

    return (
        <div ref={ref} className="h-[216px] max-h-[216px] flex flex-col overflow-auto gap-1" style={{ scrollbarWidth: 'none' }}>
            {children}
        </div>
    )
}

function LiveGameView({ game, champions }: { game: any; champions: Champions }) {
    const { blueTeam, redTeam } = useMemo(() => {
        if (!game?.participants) return { blueTeam: [], redTeam: [] }
        const map = (p: any) => ({
            championId: p.championId,
            rosterName: p.player?.rosterName || p.summoner?.gameName || 'Unknown',
            gameName: p.summoner?.gameName || p.riotId?.split('#')[0] || '',
            tagLine: p.summoner?.tagLine || '',
            photo: p.player?.photo || null,
            nationalities: p.player?.nationalities?.map((n: any) => n.code || n) || [],
            rank: p.summoner?.rank || 'UNRANKED',
            leaguePoints: p.summoner?.leaguePoints || 0,
            isKnown: !!p.player,
        })
        return {
            blueTeam: game.participants.filter((p: any) => p.teamId === 100).map(map),
            redTeam: game.participants.filter((p: any) => p.teamId === 200).map(map),
        }
    }, [game])

    const platform = (game.platformId || 'EUW').replace(/\d+$/, '').toUpperCase()

    return (
        <div className="w-full h-screen flex flex-col justify-end text-[#fafafa] overflow-hidden" style={{ fontFamily: "'Public Sans', sans-serif", lineHeight: 1, background: 'transparent' }}>
            <div className="flex w-full h-[246px] border-y-4 border-[#8236E1] rounded-t-lg">
                <div className="w-[240px] bg-[#121212] rounded-tl-lg flex items-center justify-center border-r border-r-[#212121]">
                    <img src={`${CDN_URL}/web/Logo.svg`} alt="" className="w-40 h-auto object-contain" />
                </div>
                <div className="flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 border-r border-r-[#212121] overflow-hidden">
                    {blueTeam.filter((p: any) => p.isKnown).length > 0
                        ? blueTeam.filter((p: any) => p.isKnown).map((p: any, i: number) => <PlayerRow key={i} player={p} champions={champions} />)
                        : <div className="h-full flex items-center justify-center text-center"><div className="w-[164px] text-sm">There aren't any known players on the <br /><span className="text-[#1061FF] font-bold">BLUE Team.</span></div></div>
                    }
                    <div className="w-full h-1 bg-[#1061FF] absolute top-full left-0" />
                </div>
                <div className="w-[695px] flex flex-col relative">
                    <div className="h-[26px] flex justify-center items-center gap-1 text-xs bg-[#121212] border-b border-b-[#212121] text-[#fafafa]/80">
                        Games are being played on <span className="text-[#A560FB] font-semibold">{platform}</span> server.
                    </div>
                    <div className="h-[224px]" style={{ borderTop: '16px solid #121212', borderBottom: '0', borderLeft: '26px solid #121212', borderRight: '17px solid #121212' }} />
                    <div className="w-1/2 h-1 bg-[#1061FF] absolute top-full left-0" />
                    <div className="w-1/2 h-1 bg-[#CD3E3E] absolute top-full right-0" />
                </div>
                <div className="flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 border-l border-l-[#212121] overflow-hidden">
                    {redTeam.filter((p: any) => p.isKnown).length > 0
                        ? redTeam.filter((p: any) => p.isKnown).map((p: any, i: number) => <PlayerRow key={i} player={p} champions={champions} />)
                        : <div className="h-full flex items-center justify-center text-center"><div className="w-[164px] text-sm">There aren't any known players on the <br /><span className="text-[#CD3E3E] font-bold">RED Team.</span></div></div>
                    }
                    <div className="w-full h-1 bg-[#CD3E3E] absolute top-full left-0" />
                </div>
                <div className="w-[233px] flex flex-col border-l border-l-[#212121]">
                    <div className="w-full h-[17px] bg-[#121212] rounded-tr-lg" />
                    <div className="h-[233px]" style={{ borderLeft: '15px solid #121212', borderRight: '12px solid #121212', borderTop: '10px solid #121212', borderBottom: '10px solid #121212' }} />
                </div>
            </div>
        </div>
    )
}

function MatchCard({ match, game, champions }: { match: PollData['options'][0]; game?: ActiveGame; champions: Champions }) {
    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-col items-center justify-center gap-0.5 h-10 rounded-xl bg-[#8236E1] text-xs font-bold">
                <div className="flex gap-0.5 items-center">
                    Match {match.index}
                    <span>—</span>
                    <div className="flex max-h-4 px-1 py-0.5 items-center justify-center gap-0.5 rounded-md bg-[#282828] text-[11px] font-medium">
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path fillRule="evenodd" clipRule="evenodd" d="M10.5 6C10.5 8.48529 8.48529 10.5 6 10.5C3.51472 10.5 1.5 8.48529 1.5 6C1.5 3.51472 3.51472 1.5 6 1.5C8.48529 1.5 10.5 3.51472 10.5 6ZM9.21429 6C9.21429 7.77519 7.77519 9.21429 6 9.21429C4.2248 9.21429 2.78571 7.77519 2.78571 6C2.78571 4.2248 4.2248 2.78571 6 2.78571C7.77519 2.78571 9.21429 4.2248 9.21429 6ZM5.99984 3.42847H5.1427V5.14277V5.99989L5.71412 6.2856L5.99984 6.85702H8.57129V5.99991L6.51411 5.48563L5.99984 3.42847Z" fill="#FAFAFA" /></svg>
                        {game ? `${Math.floor(game.gameLength / 60)} Mins` : '? Mins'}
                    </div>
                </div>
                <span className="opacity-70 font-medium tracking-tight">
                    {game ? `${game.proPlayers.length} Pro Players Found` : `${match.players.length} Pro Players Found`}
                </span>
            </div>
            <AutoScrollList>
                {game
                    ? game.proPlayers.map((player, pi) => <PlayerRow key={pi} player={player} champions={champions} />)
                    : match.players.map((name, pi) => (
                        <div key={pi} className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]">
                            <div className="w-full flex items-center px-2 py-1.5">
                                <span className="text-[#fafafa] text-xs font-bold">{name}</span>
                            </div>
                        </div>
                    ))
                }
            </AutoScrollList>
        </div>
    )
}

function PollView({ poll, games, champions }: { poll: PollData; games: ActiveGame[]; champions: Champions }) {
    const maxVoteItem = poll.options.reduce((max, o) => o.votes > max.votes ? o : max, poll.options[0])
    const isEnded = poll.status === 'ended'
    const visibleOptions = poll.options.slice(0, 4)

    const leftOptions = visibleOptions.slice(0, 2)
    const rightOptions = visibleOptions.slice(2, 4)

    return (
        <div className="w-full h-screen flex flex-col justify-end text-[#fafafa] overflow-hidden" style={{ fontFamily: "'Public Sans', sans-serif", lineHeight: 1, background: 'transparent' }}>
            <div className="flex min-h-[288px] border-t-4 border-[#8236E1] rounded-t-lg bg-[#121212] overflow-hidden">
                <div className="w-[690px] shrink-0 grid grid-cols-2 gap-2 p-3 pb-0 border-r border-r-[#212121]">
                    {leftOptions.map((match) => (
                        <MatchCard key={match.index} match={match} game={games[match.index - 1]} champions={champions} />
                    ))}
                </div>

                <div className="w-[540px] shrink-0 flex flex-col items-center justify-center gap-5 p-4">
                    <div className="flex flex-col items-center gap-4">
                        <img src={`${CDN_URL}/web/Logo.svg`} alt="" className="w-auto h-10 object-contain" />
                        <div className="text-[13px] text-[#fafafa]/80">
                            Games are being played on <span className="text-[#A560FB] font-semibold">EUW</span> server.
                        </div>
                    </div>
                    <div className="flex flex-col items-center gap-4">
                        <div className="flex flex-col items-center gap-2 text-center">
                            <span className="text-xl font-semibold uppercase">
                                {isEnded && poll.winner ? `Match ${poll.winner} has been selected.` : 'Voting has Started!'}
                            </span>
                            <span className="text-xs text-[#fafafa]/80">
                                {isEnded && poll.winner
                                    ? 'Please wait while the match is loading.'
                                    : <>You can vote by writing the <span className="text-sm text-[#A560FB] font-bold">!vote[number]</span> of the match you would like to watch in the chat. <br /> Do not forget the exclamation mark before the number! :)</>
                                }
                            </span>
                        </div>
                        <div className="flex gap-3 flex-wrap justify-center">
                            {poll.options.map((opt) => (
                                <div key={opt.index} className="flex flex-col items-center gap-2 text-[13px] font-semibold tracking-tight">
                                    Match {opt.index}
                                    <div className={`flex items-center justify-center px-[18px] h-8 rounded-lg text-sm font-medium ${maxVoteItem?.index === opt.index ? 'bg-[#8236E1]' : 'bg-[#282828]'}`}>
                                        {opt.votes}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {rightOptions.length > 0 && (
                    <div className="w-[690px] shrink-0 grid grid-cols-2 gap-2 p-3 pb-0 border-l border-l-[#212121]">
                        {rightOptions.map((match) => (
                            <MatchCard key={match.index} match={match} game={games[match.index - 1]} champions={champions} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
