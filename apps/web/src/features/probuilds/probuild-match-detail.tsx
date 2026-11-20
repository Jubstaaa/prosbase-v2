import { ErrorMessage } from '@/components/error-message.tsx'
import type { DdragonRuneTree } from '@/lib/ddragon.ts'
import { useChampionsByKey } from '@/lib/use-ddragon.ts'
import { cn } from '@/lib/utils.ts'
import { Spinner } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useState, useMemo } from 'react'
import { MatchScoreboard } from './match-scoreboard.tsx'
import type { ScoreboardTeam } from './match-scoreboard.types.ts'
import { PlayerBuild, type ListingPerks } from './probuild-player-build.tsx'
import { ownedItems } from './owned-items.ts'
import { probuildQueries } from './probuilds.queries.ts'

export function MatchDetail({
    matchId,
    runes,
    ownerMatchInfoId,
    listingPerks,
}: {
    matchId: string
    runes: DdragonRuneTree[]
    ownerMatchInfoId: number
    listingPerks: ListingPerks
}) {
    const [tab, setTab] = useState<'build' | 'summary'>('build')

    const { data, isLoading, isLoadingError, refetch } = useQuery(probuildQueries.detail(matchId))
    const { data: champions } = useChampionsByKey()

    const scoreboardTeams = useMemo<ScoreboardTeam[]>(() => {
        if (!data?.teams) return []
        const durationSeconds =
            data.gameDurationMinutes != null ? data.gameDurationMinutes * 60 + (data.gameDurationSeconds ?? 0) : undefined
        return data.teams.map((team) => ({
            teamId: team.teamId,
            win: team.win,
            durationSeconds,
            objectives: team.objectives
                ? {
                      towerKills: team.objectives.towerKills,
                      dragonKills: team.objectives.dragonKills,
                      baronKills: team.objectives.baronKills,
                      inhibitorKills: team.objectives.inhibitorKills,
                      riftHeraldKills: team.objectives.riftHeraldKills,
                      voidMonsterKills: team.objectives.voidMonsterKills,
                  }
                : undefined,
            bans: [team.objectives?.ban1, team.objectives?.ban2, team.objectives?.ban3, team.objectives?.ban4, team.objectives?.ban5]
                .filter((id): id is number => id != null && id > 0)
                .map((id) => ({ championId: id })),
            players: team.players.map((p) => {
                const cs = (p.totalMinionsKilled ?? 0) + (p.totalAllyJungleMinionsKilled ?? 0) + (p.totalEnemyJungleMinionsKilled ?? 0)
                const items = ownedItems([p.item0, p.item1, p.item2, p.item3, p.item4, p.item5])
                const isGhost = !p.gameName
                return {
                    championId: p.championId ?? 0,
                    champLevel: p.champLevel ?? undefined,
                    spell1Id: p.summoner1Id ?? 0,
                    spell2Id: p.summoner2Id ?? 0,
                    mainRuneId: p.primaryPerk1 ?? undefined,
                    subStyleId: p.subStyle ?? undefined,
                    gameName: p.gameName ?? '',
                    tagLine: p.tagLine,
                    role: p.teamPosition ?? undefined,
                    kda: { kills: p.kills ?? 0, deaths: p.deaths ?? 0, assists: p.assists ?? 0 },
                    cs,
                    damage: p.totalDamageDealtToChampions ?? undefined,
                    visionScore: p.visionScore ?? undefined,
                    goldEarned: p.goldEarned ?? undefined,
                    items,
                    wardItem: p.item6 ?? undefined,
                    roleBoundItem: p.roleBoundItem ?? undefined,
                    isGhost,
                    pro: p.rosterName
                        ? {
                              name: p.rosterName,
                              slug: p.playerSlug ?? '',
                              role: p.teamPosition ?? '',
                              photo: p.playerPhoto,
                          }
                        : undefined,
                }
            }),
        }))
    }, [data])

    if (isLoading) {
        return (
            <div className="flex justify-center py-6 border-t border-white/5">
                <Spinner color="current" className="size-5 text-brand-500" />
            </div>
        )
    }

    if (isLoadingError) {
        return <ErrorMessage message="Failed to load this match." onRetry={() => void refetch()} className="border-t border-white/5 py-6" />
    }

    if (!data?.teams) return null

    const ownerPlayer = data.teams.flatMap((t) => t.players).find((p) => p.id === ownerMatchInfoId)
    // Without the owner there is no build to show, and no tabs to switch away from an empty one.
    const shownTab = ownerPlayer ? tab : 'summary'

    return (
        <div className="border-t border-white/5">
            {ownerPlayer && (
                <div className="flex gap-1.5 px-4 pt-3 pb-1">
                    <button
                        onClick={() => setTab('build')}
                        className={cn(
                            'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                            tab === 'build' ? 'bg-brand-700 text-white' : 'bg-pb-grayhover text-white/50 hover:text-white/80',
                        )}
                    >
                        Build
                    </button>
                    <button
                        onClick={() => setTab('summary')}
                        className={cn(
                            'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                            tab === 'summary' ? 'bg-brand-700 text-white' : 'bg-pb-grayhover text-white/50 hover:text-white/80',
                        )}
                    >
                        Summary
                    </button>
                </div>
            )}

            {shownTab === 'build' && ownerPlayer && <PlayerBuild player={ownerPlayer} runes={runes} listingPerks={listingPerks} />}

            {shownTab === 'summary' && (
                <div className="p-3">
                    <MatchScoreboard teams={scoreboardTeams} mode="completed" champions={champions} runes={runes} />
                </div>
            )}
        </div>
    )
}
