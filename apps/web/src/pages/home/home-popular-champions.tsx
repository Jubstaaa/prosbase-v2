import { queryOptions, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { ChampionIcon } from '@/components/lol/champion-icon.tsx'
import { DataFreshness } from '@/components/ui/data-freshness.tsx'
import { api } from '@/lib/api.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'

import { HomeSection } from './home-section.tsx'
import { SectionError, SectionSkeleton } from './home-status.tsx'

const POPULAR_CHAMPIONS = 8

export function HomePopularChampions() {
    const query = useQuery(popularChampionsQuery(POPULAR_CHAMPIONS))
    const { data: popular } = query
    const { data: championsByKey } = useChampionsByKey()
    const popularChampions = useMemo(
        () =>
            (popular?.data ?? []).map(entry => ({
                ...entry,
                champion: championsByKey?.get(entry.championId),
            })),
        [popular, championsByKey]
    )

    return (
        <HomeSection
            icon="champions"
            title="Most Played Champions"
            viewAllTo="/champions">
            {query.isLoading && <SectionSkeleton rows={2} />}
            <SectionError query={query} />
            {popularChampions.length > 0 && (
                <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        {popularChampions.map(entry => (
                            <Link
                                className="flex items-center gap-3 rounded-xl border border-white/5 bg-pb-graymid px-3 py-2.5 transition-colors hover:border-brand-500/30"
                                key={entry.championId}
                                to={
                                    entry.champion
                                        ? `/champions/${entry.champion.id}`
                                        : '/champions'
                                }>
                                <ChampionIcon
                                    championId={entry.championId}
                                    size="md"
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-[13px] font-bold">
                                        {entry.champion?.name ??
                                            `#${entry.championId}`}
                                    </p>
                                    <p className="text-2xs text-white/50">
                                        {entry.picks.toLocaleString('en-US')}{' '}
                                        games · {entry.share}%
                                    </p>
                                </div>
                            </Link>
                        ))}
                    </div>
                    <DataFreshness
                        freshness={popular?.meta.freshness ?? null}
                    />
                </>
            )}
        </HomeSection>
    )
}

function popularChampionsQuery(limit: number) {
    return queryOptions({
        queryFn: () => api.popularChampions(limit),
        queryKey: ['champion-stats', 'popular', limit],
    })
}
