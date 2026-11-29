import { Spinner } from '@heroui/react'
import {
    type QueryKey,
    useQuery,
    type UseQueryOptions,
} from '@tanstack/react-query'
import { type ReactNode, useEffect, useMemo, useState } from 'react'

import type { ScoreboardTeam } from '@/features/probuilds/match-scoreboard.types.ts'
import type { ApiResult } from '@/lib/api.ts'

import { Icon } from '@/components/icons/icon.tsx'
import { MatchScoreboard } from '@/features/probuilds/match-scoreboard.tsx'
import { formatDuration } from '@/lib/format.ts'
import { useChampionsByKey, useRunes } from '@/lib/lol/use-ddragon.ts'

type LiveGame = ApiResult<'playerLiveGame'>

const CLOCK_OFFSET_SECONDS = 120

const MESSAGE_BOX =
    'text-center py-20 bg-pb-graymid rounded-[28px] border border-white/5 font-bold text-white/50'

interface LiveGamePanelProps<TQueryKey extends QueryKey> {
    emptyMessage?: string
    query: UseQueryOptions<LiveGame, Error, LiveGame, TQueryKey>
    regionLabel?: string
}

export function LiveGamePanel<TQueryKey extends QueryKey>({
    emptyMessage = 'Player is not currently in game',
    query,
    regionLabel,
}: LiveGamePanelProps<TQueryKey>) {
    const { data: runes } = useRunes()
    const { data: champions } = useChampionsByKey()

    const { data: match, error, isError, isLoading } = useQuery(query)

    const teams = useMemo<ScoreboardTeam[]>(() => {
        if (!match?.participants) return []

        const mapParticipants = (participants: typeof match.participants) =>
            participants.map(p => {
                const champ = champions?.get(p.championId)
                const gameName = p.summoner?.gameName || p.riotId || ''
                const tagLine = p.summoner?.tagLine || null
                const normalizedName = gameName.toLowerCase()
                const isGhost =
                    !p.player &&
                    !!champ &&
                    (normalizedName === champ.name.toLowerCase() ||
                        normalizedName.startsWith('summoner') ||
                        normalizedName === '')
                const stats = p.summoner?.playerId ? p.summoner : null

                return {
                    championId: p.championId,
                    gameName,
                    isGhost,
                    mainRuneId: p.perks?.perkIds[0],
                    pro: p.player
                        ? {
                              name: p.player.rosterName ?? gameName,
                              photo: p.player.photo,
                              role: p.player.role,
                              slug: p.player.slug,
                          }
                        : undefined,
                    rank: stats
                        ? {
                              division: undefined,
                              losses: stats.losses ?? 0,
                              lp: stats.leaguePoints ?? 0,
                              tier: stats.rank ? stats.rank : 'UNRANKED',
                              wins: stats.wins ?? 0,
                          }
                        : undefined,
                    role: p.player?.role,
                    spell1Id: p.spell1Id,
                    spell2Id: p.spell2Id,
                    subStyleId: p.perks?.perkSubStyle,
                    tagLine,
                }
            })

        const blueTeam = match.participants.filter(p => p.teamId === 200)
        const redTeam = match.participants.filter(p => p.teamId === 100)

        return [
            {
                bans: match.bannedChampions.filter(b => b.teamId === 200),
                players: mapParticipants(
                    blueTeam.length ? blueTeam : match.participants.slice(0, 5)
                ),
                teamId: 200,
            },
            {
                bans: match.bannedChampions.filter(b => b.teamId === 100),
                players: mapParticipants(
                    redTeam.length ? redTeam : match.participants.slice(5, 10)
                ),
                teamId: 100,
            },
        ]
    }, [champions, match])

    const scoreboard = match ? (
        <MatchScoreboard
            champions={champions}
            header={
                <div className="bg-pb-graymid rounded-[28px] p-4 border border-white/[0.02] shadow-2xl">
                    <div className="bg-[#1a1a1a] rounded-2xl h-16 px-4 lg:px-6 flex items-center justify-between border border-white/5">
                        <div className="flex items-center gap-4 lg:gap-6">
                            <div className="bg-brand-700 px-4 lg:px-6 py-1.5 rounded-xl text-xs font-black text-white uppercase tracking-widest shadow-lg">
                                {(
                                    regionLabel ?? match.platformId
                                ).toUpperCase()}
                            </div>
                            <div className="flex flex-col text-left">
                                <span className="text-sm font-black text-white uppercase tracking-tight">
                                    Ranked Solo/Duo
                                </span>
                                <span className="text-3xs font-bold text-white/50 uppercase tracking-widest mt-1 hidden lg:inline">
                                    Summoners Rift • Classic
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 bg-pb-grayhover px-4 lg:px-5 py-2 rounded-xl border border-white/5 shadow-inner">
                            <Icon
                                className="w-5 h-5 text-brand-500"
                                type="clock"
                            />
                            <LiveClock
                                gameLength={match.gameLength}
                                key={match.gameLength}
                            />
                        </div>
                    </div>
                </div>
            }
            mode="live"
            runes={runes ?? []}
            teams={teams}
        />
    ) : null

    const noGame = !isLoading && !isError && !match

    return (
        <>
            <div className={noGame ? MESSAGE_BOX : undefined} role="status">
                {noGame ? emptyMessage : null}
            </div>
            <LiveGameBody
                error={error}
                isLoading={isLoading}
                scoreboard={scoreboard}
            />
        </>
    )
}

function LiveClock({ gameLength }: { gameLength: number }) {
    const [seconds, setSeconds] = useState(
        gameLength ? gameLength + CLOCK_OFFSET_SECONDS : 0
    )

    useEffect(() => {
        if (!gameLength) return
        const interval = setInterval(() => {
            setSeconds(current => current + 1)
        }, 1000)
        return () => {
            clearInterval(interval)
        }
    }, [gameLength])

    return (
        <span className="text-lg font-black text-white tabular-nums">
            {formatDuration(seconds)}
        </span>
    )
}

function LiveGameBody({
    error,
    isLoading,
    scoreboard,
}: {
    error: Error | null
    isLoading: boolean
    scoreboard: ReactNode
}) {
    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-6 text-foreground">
                <Spinner className="text-brand-500" color="current" />
                <span className="text-xs font-black text-white/50 uppercase tracking-[0.4em]">
                    Synchronizing Game Data...
                </span>
            </div>
        )
    }

    if (error) {
        return (
            <div className={MESSAGE_BOX} role="alert">
                {error.message || 'Could not check for a live game.'}
            </div>
        )
    }
    return scoreboard
}
