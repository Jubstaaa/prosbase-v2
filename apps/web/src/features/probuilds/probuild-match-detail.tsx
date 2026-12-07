import { Spinner } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import type { DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { cn } from '@/lib/cn.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'

import { MatchScoreboard } from './match-scoreboard.tsx'
import { type ListingPerks, PlayerBuild } from './probuild-player-build.tsx'
import { probuildQueries } from './probuilds.queries.ts'
import { buildScoreboardTeams } from './scoreboard-teams.ts'

type DetailTab = 'build' | 'summary'

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
    { id: 'build', label: 'Build' },
    { id: 'summary', label: 'Summary' },
]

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
    const [tab, setTab] = useState<DetailTab>('build')

    const { data, isLoading, isLoadingError, refetch } = useQuery(
        probuildQueries.detail(matchId)
    )
    const { data: champions } = useChampionsByKey()

    const scoreboardTeams = useMemo(() => buildScoreboardTeams(data), [data])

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
            {ownerPlayer && <TabButtons onChange={setTab} tab={tab} />}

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

function TabButtons({
    onChange,
    tab,
}: {
    onChange: (tab: DetailTab) => void
    tab: DetailTab
}) {
    return (
        <div className="flex gap-1.5 px-4 pt-3 pb-1">
            {DETAIL_TABS.map(option => (
                <button
                    className={cn(
                        'flex-1 h-10 flex items-center justify-center text-sm font-semibold rounded-xl transition-colors',
                        tab === option.id
                            ? 'bg-brand-700 text-white'
                            : 'bg-pb-grayhover text-white/50 hover:text-white/80'
                    )}
                    key={option.id}
                    onClick={() => {
                        onChange(option.id)
                    }}>
                    {option.label}
                </button>
            ))}
        </div>
    )
}
