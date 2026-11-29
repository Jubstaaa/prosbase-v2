import type {
    OverlayActiveGame,
    OverlayPoll,
    OverlayPollOption,
    OverlayProPlayer,
} from '@prosbase/shared'

import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { ApiResult } from '@/lib/api.ts'
import type { DdragonChampion } from '@/lib/lol/ddragon.ts'

import { CDN_URL, getPlayerImage } from '@/lib/images.ts'
import { getChampionIcon } from '@/lib/lol/ddragon.ts'

import {
    getSpectateTarget,
    overlayChampionsQuery,
    overlayGameQuery,
    overlayKeyQuery,
    overlayStateQuery,
} from './overlay.queries.ts'

type Champions = Record<string, DdragonChampion>

const NO_CHAMPIONS: Champions = {}

type PlayerCard = Pick<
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

export function OverlayPage() {
    const [key] = useState(getOverlayKey)
    const authorized = useQuery(overlayKeyQuery(key)).data?.valid === true
    const { data: champions = NO_CHAMPIONS } = useQuery(
        overlayChampionsQuery(authorized)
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

function AutoScrollList({ children }: { children: React.ReactNode }) {
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const current = ref.current
        if (!current) return
        const el: HTMLDivElement = current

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
        let phase: 'down' | 'holdBottom' | 'holdTop' | 'up' = 'down'

        function tick() {
            const max = el.scrollHeight - el.clientHeight
            const elapsed = Date.now() - phaseStart

            if (max <= 0) {
                el.scrollTop = 0
                phase = 'down'
                phaseStart = Date.now()
                raf = requestAnimationFrame(tick)
                return
            }

            if (phase === 'down' || phase === 'up') {
                const goingDown = phase === 'down'
                const progress = Math.min(elapsed, SCROLL_MS)
                el.scrollTop = goingDown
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
        return () => {
            cancelAnimationFrame(raf)
        }
    }, [])

    return (
        <div
            className="h-[216px] max-h-[216px] flex flex-col overflow-auto gap-1"
            ref={ref}
            style={{ scrollbarWidth: 'none' }}>
            {children}
        </div>
    )
}

function getChampionImageUrl(championId: number, champions: Champions): string {
    const champion = Object.values(champions).find(
        entry => Number(entry.key) === championId
    )
    return champion ? getChampionIcon(champion.image.full) : ''
}

function getOverlayKey(): string {
    return new URLSearchParams(window.location.search).get('key') || ''
}

function PlayerRow({
    champions,
    player,
}: {
    champions: Champions
    player: PlayerCard
}) {
    const champUrl = getChampionImageUrl(player.championId, champions)
    const photo = getPlayerImage(player.photo)
    const flagUrl = player.nationalities[0]
        ? `https://flagsapi.com/${player.nationalities[0].toUpperCase()}/flat/64.png`
        : null
    const rankTier = player.rank?.split(' ')[0]?.toLowerCase() || 'unranked'
    const rankIcon = `${CDN_URL}/mini-ranks/${rankTier}.webp`

    return (
        <div className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]">
            <div className="flex gap-0.5 items-center shrink-0">
                {champUrl && (
                    <img alt="" className="w-9 h-9 rounded-md" src={champUrl} />
                )}
                <img
                    alt=""
                    className="w-9 h-9 rounded-md bg-[#0e0e0e] object-cover object-top"
                    src={photo}
                />
            </div>
            <div className="w-full flex items-center justify-between">
                <div className="flex flex-col justify-center items-start">
                    <div className="flex gap-1 items-center">
                        {flagUrl && (
                            <img
                                alt=""
                                className="w-4 h-2.5 rounded-[1px] object-cover"
                                src={flagUrl}
                            />
                        )}
                        <span className="text-[#fafafa] text-xs font-bold">
                            {player.rosterName}
                        </span>
                    </div>
                    <span className="text-[#fafafa] text-xs font-semibold opacity-70">
                        {player.gameName}{' '}
                        <span className="font-normal">#{player.tagLine}</span>
                    </span>
                </div>
                <div className="flex items-center gap-1 w-16">
                    <img
                        alt=""
                        className="w-5 h-auto object-contain"
                        src={rankIcon}
                    />
                    <span className="text-[11px] text-[#fafafa] font-semibold">
                        {player.leaguePoints} LP
                    </span>
                </div>
            </div>
        </div>
    )
}

const TEAM_SIDES = {
    blue: {
        bar: 'bg-[#1061FF]',
        border: 'border-r border-r-[#212121]',
        color: 'text-[#1061FF]',
        label: 'BLUE',
    },
    red: {
        bar: 'bg-[#CD3E3E]',
        border: 'border-l border-l-[#212121]',
        color: 'text-[#CD3E3E]',
        label: 'RED',
    },
} as const

type LiveGame = NonNullable<ApiResult<'liveGame'>>

function LiveGameView({
    champions,
    game,
}: {
    champions: Champions
    game: Omit<LiveGame, 'participants'> & {
        participants?: LiveGame['participants'] | undefined
    }
}) {
    const { blueTeam, redTeam } = useMemo(() => {
        if (!game.participants) return { blueTeam: [], redTeam: [] }
        const map = (p: LiveGame['participants'][number]) => ({
            championId: p.championId,
            gameName: p.summoner?.gameName || p.riotId?.split('#')[0] || '',
            isKnown: !!p.player,
            leaguePoints: p.summoner?.leaguePoints ?? 0,

            nationalities: nationalitiesOf(p.player),
            photo: p.player?.photo || null,
            rank: p.summoner?.rank || 'UNRANKED',
            rosterName:
                p.player?.rosterName || p.summoner?.gameName || 'Unknown',
            tagLine: p.summoner?.tagLine || '',
        })
        return {
            blueTeam: game.participants.filter(p => p.teamId === 100).map(map),
            redTeam: game.participants.filter(p => p.teamId === 200).map(map),
        }
    }, [game])

    const platform = (game.platformId || 'EUW')
        .replace(/\d+$/, '')
        .toUpperCase()

    return (
        <div
            className="w-full h-screen flex flex-col justify-end text-[#fafafa] overflow-hidden"
            style={{
                background: 'transparent',
                fontFamily: "'Public Sans', sans-serif",
                lineHeight: 1,
            }}>
            <div className="flex w-full h-[246px] border-y-4 border-[#8236E1] rounded-t-lg">
                <div className="w-[240px] bg-[#121212] rounded-tl-lg flex items-center justify-center border-r border-r-[#212121]">
                    <img
                        alt=""
                        className="w-40 h-auto object-contain"
                        src={`${CDN_URL}/web/Logo.svg`}
                    />
                </div>
                <TeamColumn
                    champions={champions}
                    players={blueTeam}
                    side="blue"
                />
                <div className="w-[695px] flex flex-col relative">
                    <div className="h-[26px] flex justify-center items-center gap-1 text-xs bg-[#121212] border-b border-b-[#212121] text-[#fafafa]/80">
                        Games are being played on{' '}
                        <span className="text-[#A560FB] font-semibold">
                            {platform}
                        </span>{' '}
                        server.
                    </div>
                    <div
                        className="h-[224px]"
                        style={{
                            borderBottom: '0',
                            borderLeft: '26px solid #121212',
                            borderRight: '17px solid #121212',
                            borderTop: '16px solid #121212',
                        }}
                    />
                    <div className="w-1/2 h-1 bg-[#1061FF] absolute top-full left-0" />
                    <div className="w-1/2 h-1 bg-[#CD3E3E] absolute top-full right-0" />
                </div>
                <TeamColumn
                    champions={champions}
                    players={redTeam}
                    side="red"
                />
                <div className="w-[233px] flex flex-col border-l border-l-[#212121]">
                    <div className="w-full h-[17px] bg-[#121212] rounded-tr-lg" />
                    <div
                        className="h-[233px]"
                        style={{
                            borderBottom: '10px solid #121212',
                            borderLeft: '15px solid #121212',
                            borderRight: '12px solid #121212',
                            borderTop: '10px solid #121212',
                        }}
                    />
                </div>
            </div>
        </div>
    )
}

function MatchCard({
    champions,
    game,
    match,
}: {
    champions: Champions
    game?: OverlayActiveGame | undefined
    match: OverlayPollOption
}) {
    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-col items-center justify-center gap-0.5 h-10 rounded-xl bg-[#8236E1] text-xs font-bold">
                <div className="flex gap-0.5 items-center">
                    Match {match.index}
                    <span>—</span>
                    <div className="flex max-h-4 px-1 py-0.5 items-center justify-center gap-0.5 rounded-md bg-[#282828] text-[11px] font-medium">
                        <svg
                            fill="none"
                            height="12"
                            viewBox="0 0 12 12"
                            width="12">
                            <path
                                clipRule="evenodd"
                                d="M10.5 6C10.5 8.48529 8.48529 10.5 6 10.5C3.51472 10.5 1.5 8.48529 1.5 6C1.5 3.51472 3.51472 1.5 6 1.5C8.48529 1.5 10.5 3.51472 10.5 6ZM9.21429 6C9.21429 7.77519 7.77519 9.21429 6 9.21429C4.2248 9.21429 2.78571 7.77519 2.78571 6C2.78571 4.2248 4.2248 2.78571 6 2.78571C7.77519 2.78571 9.21429 4.2248 9.21429 6ZM5.99984 3.42847H5.1427V5.14277V5.99989L5.71412 6.2856L5.99984 6.85702H8.57129V5.99991L6.51411 5.48563L5.99984 3.42847Z"
                                fill="#FAFAFA"
                                fillRule="evenodd"
                            />
                        </svg>
                        {game
                            ? `${Math.floor(game.gameLength / 60)} Mins`
                            : '? Mins'}
                    </div>
                </div>
                <span className="opacity-70 font-medium tracking-tight">
                    {game
                        ? `${game.proPlayers.length} Pro Players Found`
                        : `${match.players.length} Pro Players Found`}
                </span>
            </div>
            <AutoScrollList>
                {game
                    ? game.proPlayers.map((player, pi) => (
                          <PlayerRow
                              champions={champions}
                              key={pi}
                              player={player}
                          />
                      ))
                    : match.players.map((name, pi) => (
                          <div
                              className="w-full flex items-center gap-2 rounded-lg p-0.5 pr-2 bg-[#282828]"
                              key={pi}>
                              <div className="w-full flex items-center px-2 py-1.5">
                                  <span className="text-[#fafafa] text-xs font-bold">
                                      {name}
                                  </span>
                              </div>
                          </div>
                      ))}
            </AutoScrollList>
        </div>
    )
}

function nationalitiesOf(
    player:
        null | undefined | { nationalities?: undefined | { code: string }[] }
) {
    return player?.nationalities?.map(n => n.code) ?? []
}

function PollView({
    champions,
    games,
    poll,
}: {
    champions: Champions
    games: OverlayActiveGame[]
    poll: OverlayPoll
}) {
    const maxVoteItem = poll.options.reduce<OverlayPollOption | undefined>(
        (max, o) => (max && max.votes >= o.votes ? max : o),
        undefined
    )
    const isEnded = poll.status === 'ended'
    const visibleOptions = poll.options.slice(0, 4)

    const leftOptions = visibleOptions.slice(0, 2)
    const rightOptions = visibleOptions.slice(2, 4)

    return (
        <div
            className="w-full h-screen flex flex-col justify-end text-[#fafafa] overflow-hidden"
            style={{
                background: 'transparent',
                fontFamily: "'Public Sans', sans-serif",
                lineHeight: 1,
            }}>
            <div className="flex min-h-[288px] border-t-4 border-[#8236E1] rounded-t-lg bg-[#121212] overflow-hidden">
                <div className="w-[690px] shrink-0 grid grid-cols-2 gap-2 p-3 pb-0 border-r border-r-[#212121]">
                    {leftOptions.map(match => (
                        <MatchCard
                            champions={champions}
                            game={games[match.index - 1]}
                            key={match.index}
                            match={match}
                        />
                    ))}
                </div>

                <div className="w-[540px] shrink-0 flex flex-col items-center justify-center gap-5 p-4">
                    <div className="flex flex-col items-center gap-4">
                        <img
                            alt=""
                            className="w-auto h-10 object-contain"
                            src={`${CDN_URL}/web/Logo.svg`}
                        />
                        <div className="text-[13px] text-[#fafafa]/80">
                            Games are being played on{' '}
                            <span className="text-[#A560FB] font-semibold">
                                EUW
                            </span>{' '}
                            server.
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
                                {isEnded && poll.winner ? (
                                    'Please wait while the match is loading.'
                                ) : (
                                    <>
                                        You can vote by writing the{' '}
                                        <span className="text-sm text-[#A560FB] font-bold">
                                            !vote[number]
                                        </span>{' '}
                                        of the match you would like to watch in
                                        the chat. <br /> Do not forget the
                                        exclamation mark before the number! :)
                                    </>
                                )}
                            </span>
                        </div>
                        <div className="flex gap-3 flex-wrap justify-center">
                            {poll.options.map(opt => (
                                <div
                                    className="flex flex-col items-center gap-2 text-[13px] font-semibold tracking-tight"
                                    key={opt.index}>
                                    Match {opt.index}
                                    <div
                                        className={`flex items-center justify-center px-[18px] h-8 rounded-lg text-sm font-medium ${maxVoteItem?.index === opt.index ? 'bg-[#8236E1]' : 'bg-[#282828]'}`}>
                                        {opt.votes}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {rightOptions.length > 0 && (
                    <div className="w-[690px] shrink-0 grid grid-cols-2 gap-2 p-3 pb-0 border-l border-l-[#212121]">
                        {rightOptions.map(match => (
                            <MatchCard
                                champions={champions}
                                game={games[match.index - 1]}
                                key={match.index}
                                match={match}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

function TeamColumn({
    champions,
    players,
    side,
}: {
    champions: Champions
    players: (PlayerCard & { isKnown: boolean })[]
    side: keyof typeof TEAM_SIDES
}) {
    const { bar, border, color, label } = TEAM_SIDES[side]
    const known = players.filter(p => p.isKnown)
    return (
        <div
            className={`flex flex-col w-[374px] gap-1.5 bg-[#121212] relative p-3 ${border} overflow-hidden`}>
            {known.length > 0 ? (
                known.map((p, i) => (
                    <PlayerRow champions={champions} key={i} player={p} />
                ))
            ) : (
                <div className="h-full flex items-center justify-center text-center">
                    <div className="w-[164px] text-sm">
                        There aren't any known players on the <br />
                        <span className={`${color} font-bold`}>
                            {label} Team.
                        </span>
                    </div>
                </div>
            )}
            <div className={`w-full h-1 ${bar} absolute top-full left-0`} />
        </div>
    )
}
