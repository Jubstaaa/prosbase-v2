import { Spinner } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import type { DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { cn } from '@/lib/cn.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'

import type { ScoreboardTeam } from './match-scoreboard.types.ts'

import { MatchScoreboard } from './match-scoreboard.tsx'
import { ownedItems } from './owned-items.ts'
import { type ListingPerks, PlayerBuild } from './probuild-player-build.tsx'
import { probuildQueries } from './probuilds.queries.ts'

export function MatchDetail({
    listingPerks,
    matchId,
    ownerMatchInfoId,
    runes,
}: {
    listingPerks: ListingPerks
    matchId: string
    ownerMatchInfoId: number
    runes: DdragonRuneTree[]
}) {
    const [tab, setTab] = useState<'build' | 'summary'>('build')

    const { data, isLoading, isLoadingError, refetch } = useQuery(
        probuildQueries.detail(matchId)
    )
    const { data: champions } = useChampionsByKey()

    const scoreboardTeams = useMemo<ScoreboardTeam[]>(() => {
        if (!data?.teams) return []
        const durationSeconds =
            data.gameDurationMinutes != null
                ? data.gameDurationMinutes * 60 +
                  (data.gameDurationSeconds ?? 0)
                : undefined
        return data.teams.map(team => ({
            bans: [
                team.objectives?.ban1,
                team.objectives?.ban2,
                team.objectives?.ban3,
                team.objectives?.ban4,
                team.objectives?.ban5,
            ]
                .filter((id): id is number => id != null && id > 0)
                .map(id => ({ championId: id })),
            durationSeconds,
            objectives: team.objectives
                ? {
                      baronKills: team.objectives.baronKills,
                      dragonKills: team.objectives.dragonKills,
                      inhibitorKills: team.objectives.inhibitorKills,
                      riftHeraldKills: team.objectives.riftHeraldKills,
                      towerKills: team.objectives.towerKills,
                      voidMonsterKills: team.objectives.voidMonsterKills,
                  }
                : undefined,
            players: team.players.map(p => {
                const cs =
                    (p.totalMinionsKilled ?? 0) +
                    (p.totalAllyJungleMinionsKilled ?? 0) +
                    (p.totalEnemyJungleMinionsKilled ?? 0)
                const items = ownedItems([
                    p.item0,
                    p.item1,
                    p.item2,
                    p.item3,
                    p.item4,
                    p.item5,
                ])
                const isGhost = !p.gameName
                return {
                    championId: p.championId ?? 0,
                    champLevel: p.champLevel ?? undefined,
                    cs,
                    damage: p.totalDamageDealtToChampions ?? undefined,
                    gameName: p.gameName ?? '',
                    goldEarned: p.goldEarned ?? undefined,
                    isGhost,
                    items,
                    kda: {
                        assists: p.assists ?? 0,
                        deaths: p.deaths ?? 0,
                        kills: p.kills ?? 0,
                    },
                    mainRuneId: p.primaryPerk1 ?? undefined,
                    pro: p.rosterName
                        ? {
                              name: p.rosterName,
                              photo: p.playerPhoto,
                              role: p.teamPosition ?? '',
                              slug: p.playerSlug ?? '',
                          }
                        : undefined,
                    role: p.teamPosition ?? undefined,
                    roleBoundItem: p.roleBoundItem ?? undefined,
                    spell1Id: p.summoner1Id ?? 0,
                    spell2Id: p.summoner2Id ?? 0,
                    subStyleId: p.subStyle ?? undefined,
                    tagLine: p.tagLine,
                    visionScore: p.visionScore ?? undefined,
                    wardItem: p.item6 ?? undefined,
                }
            }),
            teamId: team.teamId,
            win: team.win,
        }))
    }, [data])

    if (isLoading) {
        return (
            <div className="flex justify-center py-6 border-t border-white/5">
                <Spinner className="size-5 text-brand-500" color="current" />
            </div>
        )
    }

    if (isLoadingError) {
        return (
            <ErrorMessage
                className="border-t border-white/5 py-6"
                message="Failed to load this match."
                onRetry={() => void refetch()}
            />
        )
    }

    if (!data?.teams) return null

    const ownerPlayer = data.teams
        .flatMap(t => t.players)
        .find(p => p.id === ownerMatchInfoId)

    const shownTab = ownerPlayer ? tab : 'summary'

    return (
        <div className="border-t border-white/5">
            {ownerPlayer && (
                <div className="flex gap-1.5 px-4 pt-3 pb-1">
                    <button
                        className={cn(
                            'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                            tab === 'build'
                                ? 'bg-brand-700 text-white'
                                : 'bg-pb-grayhover text-white/50 hover:text-white/80'
                        )}
                        onClick={() => {
                            setTab('build')
                        }}>
                        Build
                    </button>
                    <button
                        className={cn(
                            'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                            tab === 'summary'
                                ? 'bg-brand-700 text-white'
                                : 'bg-pb-grayhover text-white/50 hover:text-white/80'
                        )}
                        onClick={() => {
                            setTab('summary')
                        }}>
                        Summary
                    </button>
                </div>
            )}

            {shownTab === 'build' && ownerPlayer && (
                <PlayerBuild
                    listingPerks={listingPerks}
                    player={ownerPlayer}
                    runes={runes}
                />
            )}

            {shownTab === 'summary' && (
                <div className="p-3">
                    <MatchScoreboard
                        champions={champions}
                        mode="completed"
                        runes={runes}
                        teams={scoreboardTeams}
                    />
                </div>
            )}
        </div>
    )
}
