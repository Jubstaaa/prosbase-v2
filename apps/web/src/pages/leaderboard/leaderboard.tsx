import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Spinner } from '@heroui/react'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { LeaderboardRow } from '@/components/leaderboard-row-cells.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { LeaderboardFilters } from './leaderboard-filters.tsx'
import { leaderboardQueries } from './leaderboard.queries.ts'
import { useLeaderboardFilters } from './use-leaderboard-filters.ts'

export function LeaderboardPage() {
    const filterState = useLeaderboardFilters()
    const { landingRegion, landingRegionName } = filterState

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery(leaderboardQueries.list(filterState.filters))

    const items = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    // The API answers 404 for a region that does not exist, so the page agrees.
    if (filterState.isUnknownRegion) return <NotFoundPage />
    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    return (
        <PageContent
            title={landingRegionName ? `${landingRegionName} Pro Player Leaderboard` : 'Leaderboard'}
            subtitle={
                landingRegionName
                    ? `Top ranked professional players on ${landingRegionName} (${landingRegion})`
                    : 'Top ranked professional players across all regions'
            }
            freshness={data?.pages[0]?.meta.freshness ?? null}
            filters={<LeaderboardFilters state={filterState} />}
        >
            <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
                <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Rank
                    </div>
                    <div className="flex-1 min-w-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">Player</div>
                    <div className="w-[80px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Region
                    </div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Rating
                    </div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">WR</div>
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        Team
                    </div>
                    <div className="w-[110px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-2xs text-white/60">
                        League
                    </div>
                </div>

                {isLoading && items.length === 0 && (
                    <div className="flex justify-center py-10">
                        <Spinner color="current" className="text-brand-500" />
                    </div>
                )}

                {items.length > 0 && (
                    <VirtualList
                        items={items}
                        estimateSize={52}
                        renderItem={(row, i) => <LeaderboardRow row={row} index={i} showLeague />}
                    />
                )}

                {items.length === 0 && !isLoading && <EmptyState message="No players found" icon="leaderboard" />}

                <LoadMore
                    hasMore={hasNextPage}
                    loading={isFetchingNextPage}
                    failed={isFetchNextPageError}
                    onClick={() => void fetchNextPage()}
                />
            </div>
        </PageContent>
    )
}
