import { Skeleton } from '@heroui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { Icon } from '@/components/icons.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { LoadMore } from '@/components/ui/load-more.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { VirtualList } from '@/components/ui/virtual-list.tsx'
import { api } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/images.ts'

export function LeaguesPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)

    /* eslint-disable perfectionist/sort-objects */
    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        isLoading,
        isLoadingError,
        refetch,
    } = useInfiniteQuery({
        queryFn: ({ pageParam }) =>
            api.leagues({
                limit: 6,
                page: pageParam,
                ...(debouncedSearch ? { search: debouncedSearch } : {}),
            }),
        initialPageParam: 1,
        getNextPageParam: lastPage => {
            const meta = lastPage.meta
            return meta.hasNextPage ? meta.page + 1 : undefined
        },
        queryKey: ['leagues', 'list', debouncedSearch],
    })
    /* eslint-enable perfectionist/sort-objects */

    const leagues = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <SearchInput
            label="Search leagues"
            onChange={setSearch}
            placeholder="Search League"
            value={search}
        />
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle="Professional esports leagues and tournaments"
            title="Leagues">
            {isLoading &&
                leagues.length === 0 &&
                Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton
                        animationType="pulse"
                        className="h-[72px] bg-pb-graymid rounded-2xl border border-white/5"
                        key={i}
                    />
                ))}

            {leagues.length > 0 && (
                <VirtualList
                    estimateSize={84}
                    items={leagues}
                    renderItem={league => (
                        <div className="pb-2.5">
                            <Link
                                className="flex p-4 items-center gap-4 rounded-2xl bg-pb-graymid border border-white/5 hover:border-white/10 transition-colors min-w-0"
                                to={`/leagues/${league.slug}`}>
                                <div className="w-11 h-11 flex items-center justify-center flex-shrink-0 bg-white/5 rounded-xl">
                                    <Icon
                                        className="w-6 h-6 text-white/40"
                                        type="leagues"
                                    />
                                </div>

                                <h2 className="text-sm font-bold truncate flex-1 min-w-0">
                                    {league.name}
                                </h2>

                                <div className="flex items-center gap-4 flex-shrink-0">
                                    <div className="flex flex-col items-center leading-tight">
                                        <span className="text-sm font-bold tabular-nums">
                                            {league.teams.length}
                                        </span>
                                        <span className="text-3xs text-white/50">
                                            Teams
                                        </span>
                                    </div>
                                    <div className="hidden lg:flex items-center gap-1">
                                        {league.teams
                                            .slice(0, 6)
                                            .map(
                                                team =>
                                                    team.logo && (
                                                        <img
                                                            alt={team.name}
                                                            className="w-5 h-5 object-contain flex-shrink-0"
                                                            key={team.id}
                                                            referrerPolicy="no-referrer"
                                                            src={getTeamLogo(
                                                                team.logo
                                                            )}
                                                        />
                                                    )
                                            )}
                                    </div>
                                    <Icon
                                        className="w-3.5 h-3.5 text-white/20"
                                        type="arrow-right"
                                    />
                                </div>
                            </Link>
                        </div>
                    )}
                />
            )}

            {leagues.length === 0 && !isLoading && (
                <EmptyState icon="leagues" message="No leagues found" />
            )}

            <LoadMore
                failed={isFetchNextPageError}
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}
