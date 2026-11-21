import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Skeleton } from '@heroui/react'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'
import { api, type TeamListPage } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/images.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { Icon } from '@/components/icons.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { LoadMore } from '@/components/load-more.tsx'

const GRID_COLUMNS = { default: 2, sm: 3, md: 4, lg: 5, xl: 6 }

export function TeamsPage() {
    const [search, setSearch] = useState('')
    const [league, setLeague] = useState<string | null>(null)
    const [debouncedSearch] = useDebounce(search, 700)

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery({
            queryKey: ['teams', 'list', { search: debouncedSearch, league }],
            queryFn: ({ pageParam }): Promise<TeamListPage> =>
                api.teams({
                    page: pageParam,
                    limit: 50,
                    ...(debouncedSearch ? { search: debouncedSearch } : {}),
                    ...(league ? { league } : {}),
                }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) => (meta.hasNextPage ? meta.page + 1 : undefined),
        })

    const teams = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <>
            <input
                type="text"
                placeholder="Search Team"
                className="flex-1 bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            <div className="w-full sm:w-[240px]">
                <AsyncSelect
                    queryKey={['options', 'teams-leagues']}
                    value={league}
                    onChange={(value) => setLeague(typeof value === 'string' ? value : null)}
                    startIcon={<Icon type="leagues" className="w-[18px] h-[18px]" />}
                    loadOptions={async ({ search, page, limit }) => {
                        const result = await api.leagues({
                            page,
                            limit,
                            ...(search ? { search } : {}),
                        })

                        return {
                            data: (result.data ?? []).map((item) => ({
                                value: item.slug,
                                label: item.shortName || item.name,
                            })),
                            meta: result.meta,
                        }
                    }}
                    placeholder="League"
                />
            </div>
        </>
    )

    return (
        <PageContent title="Teams" subtitle="Professional esports organizations" filters={filterContent}>
            {isLoading && teams.length === 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {Array.from({ length: 12 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            animationType="pulse"
                            className="flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4"
                        >
                            <div className="w-14 h-14 rounded-xl bg-white/5" />
                            <div className="h-4 w-20 rounded bg-white/5" />
                            <div className="h-3 w-16 rounded bg-white/5 mt-auto" />
                        </Skeleton>
                    ))}
                </div>
            )}

            {teams.length > 0 && (
                <VirtualGrid
                    items={teams}
                    columns={GRID_COLUMNS}
                    estimateRowSize={176}
                    gap={12}
                    renderItem={(team) => (
                        <Link
                            to={`/teams/${team.slug}`}
                            className="group flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all h-full"
                        >
                            <div className="w-14 h-14 flex items-center justify-center flex-shrink-0">
                                {team.logo ? (
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={getTeamLogo(team.logo)}
                                        className="w-14 h-14 object-contain group-hover:scale-110 transition-transform"
                                        alt={team.name}
                                    />
                                ) : (
                                    <div className="w-14 h-14 rounded-xl bg-white/5 flex items-center justify-center">
                                        <Icon type="teams" className="w-7 h-7 text-white/15" />
                                    </div>
                                )}
                            </div>
                            <span className="text-[13px] font-bold text-center truncate w-full leading-tight">{team.name}</span>
                            <div className="flex items-center gap-1 w-full justify-center min-w-0 mt-auto">
                                <Icon type="leagues" className="w-3 h-3 text-white/30 flex-shrink-0" />
                                <span className="text-3xs font-medium text-white/50 truncate">
                                    {team.leagues?.[0]?.name ?? 'No League'}
                                </span>
                            </div>
                        </Link>
                    )}
                />
            )}

            {teams.length === 0 && !isLoading && <EmptyState message="No teams found" icon="teams" />}

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}
