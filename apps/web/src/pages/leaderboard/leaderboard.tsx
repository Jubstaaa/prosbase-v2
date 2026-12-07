import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { EmptyState } from '@/components/shared/empty-state.tsx'
import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { LoadMore } from '@/components/shared/load-more.tsx'
import { PageContent } from '@/components/shared/page-content.tsx'
import { VirtualList } from '@/components/shared/virtual-list.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'
import { LeaderboardRow } from '@/features/leaderboard/leaderboard-row-cells.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

import { LeaderboardFilters } from './leaderboard-filters.tsx'
import { leaderboardQueries } from './leaderboard.queries.ts'
import { useLeaderboardFilters } from './use-leaderboard-filters.ts'

export function LeaderboardPage() {
    const filterState = useLeaderboardFilters()
    const { landingRegion, landingRegionName } = filterState

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        isLoading,
        isLoadingError,
        refetch,
    } = useInfiniteQuery(leaderboardQueries.list(filterState.filters))

    const items = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (filterState.isUnknownRegion) return <NotFoundPage />
    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    return (
        <PageContent
            filters={<LeaderboardFilters state={filterState} />}
            freshness={data?.pages[0]?.meta.freshness ?? null}
            subtitle={
                landingRegionName
                    ? `Top ranked professional players on ${landingRegionName} (${landingRegion})`
                    : 'Top ranked professional players across all regions'
            }
            title={
                landingRegionName
                    ? `${landingRegionName} Pro Player Leaderboard`
                    : 'Leaderboard'
            }>
            <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
                <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Rank
                    </div>
                    <div className="flex-1 min-w-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Player
                    </div>
                    <div className="w-[80px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Region
                    </div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Rating
                    </div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        WR
                    </div>
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Team
                    </div>
                    <div className="w-[110px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        League
                    </div>
                </div>

                {isLoading && items.length === 0 && (
                    <div className="flex justify-center py-10">
                        <Spinner className="size-6 text-brand-500" />
                    </div>
                )}

                {items.length > 0 && (
                    <VirtualList
                        estimateSize={52}
                        items={items}
                        renderItem={(row, i) => (
                            <LeaderboardRow index={i} row={row} showLeague />
                        )}
                    />
                )}

                {items.length === 0 && !isLoading && (
                    <EmptyState icon="leaderboard" message="No players found" />
                )}

                <LoadMore
                    failed={isFetchNextPageError}
                    hasMore={hasNextPage}
                    loading={isFetchingNextPage}
                    onClick={() => void fetchNextPage()}
                />
            </div>
        </PageContent>
    )
}
