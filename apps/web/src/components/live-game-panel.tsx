import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchChampions, fetchRunes } from '@/lib/ddragon.ts'
import { Icon } from '@/components/icons.tsx'
import { MatchScoreboard } from '@/components/match-scoreboard.tsx'

import type { ScoreboardTeam } from '@/components/match-scoreboard.types.ts'

interface LiveGamePanelProps {
    queryKey: readonly unknown[]
    queryFn: () => Promise<any>
    regionLabel?: string
    emptyMessage?: string
}

export function LiveGamePanel({ queryKey, queryFn, regionLabel, emptyMessage = 'Player is not currently in game' }: LiveGamePanelProps) {
    const { data: runes } = useQuery({
        queryKey: ['ddragon-runes'],
        queryFn: fetchRunes,
        staleTime: Infinity,
    })

    const { data: champions } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const {
        data: match,
        isLoading,
        isError,
        error,
    } = useQuery({
        queryKey: [...queryKey],
        queryFn,
    })

    const [timer, setTime] = useState(0)
    const [timedGameLength, setTimedGameLength] = useState<number | undefined>(undefined)
    if (timedGameLength !== match?.gameLength) {
        setTimedGameLength(match?.gameLength)
        if (match?.gameLength) setTime(match.gameLength + 120)
    }

    useEffect(() => {
        if (!match?.gameLength) return

        const interval = setInterval(() => setTime((t) => t + 1), 1000)

        return () => clearInterval(interval)
    }, [match?.gameLength])

    const teams = useMemo<ScoreboardTeam[]>(() => {
        if (!match?.participants) return []

        const getChampById = (key: number) => Object.values(champions ?? {}).find((c: any) => Number(c.key) === key)

        const mapParticipants = (participants: any[]) =>
            participants.map((p: any) => {
                const champ = getChampById(p.championId)
                const gameName = p.riotIdGameName || p.gameName || p.summoner?.gameName || p.riotId || ''
                const tagLine = p.riotIdTagline || p.tagLine || p.summoner?.tagLine || null
                const normalizedName = gameName.toLowerCase()
                const isGhost =
                    !p.player &&
                    !!champ &&
                    (normalizedName === champ.name.toLowerCase() || normalizedName.startsWith('summoner') || normalizedName === '')
                const stats = p.summoner?.playerId ? p.summoner : null

                return {
                    championId: p.championId,
                    spell1Id: p.spell1Id ?? p.summoner1Id,
                    spell2Id: p.spell2Id ?? p.summoner2Id,
                    mainRuneId: p.perks?.perkIds?.[0] ?? p.runes?.perks?.[0],
                    subStyleId: p.perks?.perkSubStyle ?? p.runes?.subStyle,
                    gameName,
                    tagLine,
                    role: p.player?.role,
                    isGhost,
                    pro: p.player
                        ? {
                              name: p.player.rosterName ?? p.player.name ?? gameName,
                              slug: p.player.slug,
                              role: p.player.role,
                              photo: p.player.photo,
                          }
                        : undefined,
                    rank: stats
                        ? {
                              tier: stats.rank || 'UNRANKED',
                              division: undefined,
                              lp: stats.leaguePoints || 0,
                              wins: stats.wins || 0,
                              losses: stats.losses || 0,
                          }
                        : undefined,
                }
            })

        const blueTeam = match.participants.filter((p: any) => p.teamId === 200)
        const redTeam = match.participants.filter((p: any) => p.teamId === 100)

        return [
            {
                teamId: 200,
                bans: match.bannedChampions?.filter((b: any) => b.teamId === 200),
                players: mapParticipants(blueTeam.length ? blueTeam : match.participants.slice(0, 5)),
            },
            {
                teamId: 100,
                bans: match.bannedChampions?.filter((b: any) => b.teamId === 100),
                players: mapParticipants(redTeam.length ? redTeam : match.participants.slice(5, 10)),
            },
        ]
    }, [champions, match])

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-6 text-foreground">
                <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-black text-white/40 uppercase tracking-[0.4em]">Synchronizing Game Data...</span>
            </div>
        )
    }

    if (isError || !match) {
        return (
            <div className="text-center py-20 bg-pb-graymid rounded-[28px] border border-white/5 font-bold text-white/40">
                {isError ? (error as Error)?.message || emptyMessage : emptyMessage}
            </div>
        )
    }

    const minutes = Math.floor(timer / 60)
    const seconds = timer % 60
    const region = (regionLabel ?? match.platformId ?? '').toUpperCase()

    return (
        <MatchScoreboard
            teams={teams}
            mode="live"
            champions={champions ?? {}}
            runes={runes ?? []}
            header={
                <div className="bg-pb-graymid rounded-[28px] p-4 border border-white/[0.02] shadow-2xl">
                    <div className="bg-[#1a1a1a] rounded-2xl h-16 px-4 lg:px-6 flex items-center justify-between border border-white/5">
                        <div className="flex items-center gap-4 lg:gap-6">
                            <div className="bg-brand-500 px-4 lg:px-6 py-1.5 rounded-xl text-xs font-black text-white uppercase tracking-widest shadow-lg">
                                {region}
                            </div>
                            <div className="flex flex-col text-left">
                                <span className="text-sm font-black text-white uppercase tracking-tight">Ranked Solo/Duo</span>
                                <span className="text-[10px] font-bold text-white/20 uppercase tracking-widest mt-1 hidden lg:inline">
                                    Summoners Rift • Classic
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 bg-pb-grayhover px-4 lg:px-5 py-2 rounded-xl border border-white/5 shadow-inner">
                            <Icon type="clock" className="w-5 h-5 text-brand-500" />
                            <span className="text-lg font-black text-white tabular-nums">
                                {minutes}:{seconds.toString().padStart(2, '0')}
                            </span>
                        </div>
                    </div>
                </div>
            }
        />
    )
}
