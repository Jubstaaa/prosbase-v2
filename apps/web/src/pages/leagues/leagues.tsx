import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/images.ts'
import { Icon } from '@/components/icons.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import { Skeleton } from '@heroui/react'

export function LeaguesPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery({
            queryKey: ['leagues', 'list', debouncedSearch],
            queryFn: ({ pageParam }) => api.leagues({ page: pageParam, limit: 6, ...(debouncedSearch ? { search: debouncedSearch } : {}) }),
            initialPageParam: 1,
            getNextPageParam: (lastPage) => {
                const meta = lastPage.meta
                return meta.hasNextPage ? meta.page + 1 : undefined
            },
        })

    const leagues = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <input
            type="text"
            placeholder="Search League"
            className="flex-1 bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
        />
    )

    return (
        <PageContent title="Leagues" subtitle="Professional esports leagues and tournaments" filters={filterContent}>
            {isLoading &&
                leagues.length === 0 &&
                Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} animationType="pulse" className="h-[72px] bg-pb-graymid rounded-2xl border border-white/5" />
                ))}

            {leagues.length > 0 && (
                <VirtualList
                    items={leagues}
                    estimateSize={84}
                    renderItem={(league) => (
                        <div className="pb-2.5">
                            <Link
                                to={`/leagues/${league.slug}`}
                                className="flex p-4 items-center gap-4 rounded-2xl bg-pb-graymid border border-white/5 hover:border-white/10 transition-colors min-w-0"
                            >
                                <div className="w-11 h-11 flex items-center justify-center flex-shrink-0 bg-white/5 rounded-xl">
                                    <Icon type="leagues" className="w-6 h-6 text-white/40" />
                                </div>

                                <h2 className="text-sm font-bold truncate flex-1 min-w-0">{league.name}</h2>

                                <div className="flex items-center gap-4 flex-shrink-0">
                                    <div className="flex flex-col items-center leading-tight">
                                        <span className="text-sm font-bold tabular-nums">{league.teams?.length ?? 0}</span>
                                        <span className="text-3xs text-white/50">Teams</span>
                                    </div>
                                    <div className="hidden lg:flex items-center gap-1">
                                        {league.teams
                                            ?.slice(0, 6)
                                            .map(
                                                (team) =>
                                                    team.logo && (
                                                        <img
                                                            referrerPolicy="no-referrer"
                                                            key={team.id}
                                                            src={getTeamLogo(team.logo)}
                                                            className="w-5 h-5 object-contain flex-shrink-0"
                                                            alt={team.name}
                                                        />
                                                    ),
                                            )}
                                    </div>
                                    <Icon type="arrow-right" className="w-3.5 h-3.5 text-white/20" />
                                </div>
                            </Link>
                        </div>
                    )}
                />
            )}

            {leagues.length === 0 && !isLoading && <EmptyState message="No leagues found" icon="leagues" />}

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}
