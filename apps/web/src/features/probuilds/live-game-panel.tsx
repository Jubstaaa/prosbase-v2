import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, type QueryKey, type UseQueryOptions } from '@tanstack/react-query'
import { useChampionsByKey, useRunes } from '@/lib/use-ddragon.ts'
import { Icon } from '@/components/icons.tsx'
import { MatchScoreboard } from '@/features/probuilds/match-scoreboard.tsx'
import { formatDuration } from '@/lib/format.ts'
import type { ApiResult } from '@/lib/api.ts'

import type { ScoreboardTeam } from '@/features/probuilds/match-scoreboard.types.ts'
import { Spinner } from '@heroui/react'

type LiveGame = ApiResult<'playerLiveGame'>

// Added unexplained with the HeroUI redesign (bb882d1) and kept since; nothing in the history or
// the API says why. The likely intent is to offset spectator data trailing the in-game clock, so
// check it against a live game before changing it.
const CLOCK_OFFSET_SECONDS = 120

const MESSAGE_BOX = 'text-center py-20 bg-pb-graymid rounded-[28px] border border-white/5 font-bold text-white/50'

interface LiveGamePanelProps<TQueryKey extends QueryKey> {
    // /live/check and /live/player/:slug answer with the same game, or null when there is none.
    query: UseQueryOptions<LiveGame, Error, LiveGame, TQueryKey>
    regionLabel?: string
    emptyMessage?: string
}

export function LiveGamePanel<TQueryKey extends QueryKey>({
    query,
    regionLabel,
    emptyMessage = 'Player is not currently in game',
}: LiveGamePanelProps<TQueryKey>) {
    const { data: runes } = useRunes()
    const { data: champions } = useChampionsByKey()

    const { data: match, isLoading, isError, error } = useQuery(query)

    const teams = useMemo<ScoreboardTeam[]>(() => {
        if (!match?.participants) return []

        const mapParticipants = (participants: typeof match.participants) =>
            participants.map((p) => {
                const champ = champions?.get(p.championId)
                const gameName = p.summoner?.gameName || p.riotId || ''
                const tagLine = p.summoner?.tagLine || null
                const normalizedName = gameName.toLowerCase()
                const isGhost =
                    !p.player &&
                    !!champ &&
                    (normalizedName === champ.name.toLowerCase() || normalizedName.startsWith('summoner') || normalizedName === '')
                const stats = p.summoner?.playerId ? p.summoner : null

                return {
                    championId: p.championId,
                    spell1Id: p.spell1Id,
                    spell2Id: p.spell2Id,
                    mainRuneId: p.perks?.perkIds?.[0],
                    subStyleId: p.perks?.perkSubStyle,
                    gameName,
                    tagLine,
                    role: p.player?.role,
                    isGhost,
                    pro: p.player
                        ? {
                              name: p.player.rosterName ?? gameName,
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

        const blueTeam = match.participants.filter((p) => p.teamId === 200)
        const redTeam = match.participants.filter((p) => p.teamId === 100)

        return [
            {
                teamId: 200,
                bans: match.bannedChampions?.filter((b) => b.teamId === 200),
                players: mapParticipants(blueTeam.length ? blueTeam : match.participants.slice(0, 5)),
            },
            {
                teamId: 100,
                bans: match.bannedChampions?.filter((b) => b.teamId === 100),
                players: mapParticipants(redTeam.length ? redTeam : match.participants.slice(5, 10)),
            },
        ]
    }, [champions, match])

    const scoreboard = match ? (
        <MatchScoreboard
            teams={teams}
            mode="live"
            champions={champions}
            runes={runes ?? []}
            header={
                <div className="bg-pb-graymid rounded-[28px] p-4 border border-white/[0.02] shadow-2xl">
                    <div className="bg-[#1a1a1a] rounded-2xl h-16 px-4 lg:px-6 flex items-center justify-between border border-white/5">
                        <div className="flex items-center gap-4 lg:gap-6">
                            <div className="bg-brand-700 px-4 lg:px-6 py-1.5 rounded-xl text-xs font-black text-white uppercase tracking-widest shadow-lg">
                                {(regionLabel ?? match.platformId ?? '').toUpperCase()}
                            </div>
                            <div className="flex flex-col text-left">
                                <span className="text-sm font-black text-white uppercase tracking-tight">Ranked Solo/Duo</span>
                                <span className="text-3xs font-bold text-white/50 uppercase tracking-widest mt-1 hidden lg:inline">
                                    Summoners Rift • Classic
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 bg-pb-grayhover px-4 lg:px-5 py-2 rounded-xl border border-white/5 shadow-inner">
                            <Icon type="clock" className="w-5 h-5 text-brand-500" />
                            <LiveClock key={match.gameLength} gameLength={match.gameLength} />
                        </div>
                    </div>
                </div>
            }
        />
    ) : null

    const noGame = !isLoading && !isError && !match

    return (
        <>
            {/* No game is a result, read out politely; the region is mounted from the first render
                because one inserted together with its text is often not announced at all. */}
            <div role="status" className={noGame ? MESSAGE_BOX : undefined}>
                {noGame ? emptyMessage : null}
            </div>
            <LiveGameBody isLoading={isLoading} error={error} scoreboard={scoreboard} />
        </>
    )
}

function LiveGameBody({ isLoading, error, scoreboard }: { isLoading: boolean; error: Error | null; scoreboard: ReactNode }) {
    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-6 text-foreground">
                <Spinner color="current" className="text-brand-500" />
                <span className="text-xs font-black text-white/50 uppercase tracking-[0.4em]">Synchronizing Game Data...</span>
            </div>
        )
    }
    // A failed check is an error, announced at once.
    if (error) {
        return (
            <div role="alert" className={MESSAGE_BOX}>
                {error.message || 'Could not check for a live game.'}
            </div>
        )
    }
    return scoreboard
}

// Owns the per-second tick so it re-renders only itself, not the scoreboard around it.
function LiveClock({ gameLength }: { gameLength: number }) {
    const [seconds, setSeconds] = useState(gameLength ? gameLength + CLOCK_OFFSET_SECONDS : 0)

    useEffect(() => {
        if (!gameLength) return
        const interval = setInterval(() => setSeconds((current) => current + 1), 1000)
        return () => clearInterval(interval)
    }, [gameLength])

    return <span className="text-lg font-black text-white tabular-nums">{formatDuration(seconds)}</span>
}
