import { Skeleton } from '@heroui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { SearchInput } from '@/components/filters/search-input.tsx'
import { Icon } from '@/components/icons.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { LoadMore } from '@/components/ui/load-more.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { VirtualGrid } from '@/components/ui/virtual-grid.tsx'
import { api, type TeamListPage } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/images.ts'

const GRID_COLUMNS = { default: 2, lg: 5, md: 4, sm: 3, xl: 6 }

export function TeamsPage() {
    const [search, setSearch] = useState('')
    const [league, setLeague] = useState<null | string>(null)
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
        queryFn: ({ pageParam }): Promise<TeamListPage> =>
            api.teams({
                limit: 50,
                page: pageParam,
                ...(debouncedSearch ? { search: debouncedSearch } : {}),
                ...(league ? { league } : {}),
            }),
        initialPageParam: 1,
        getNextPageParam: ({ meta }) =>
            meta.hasNextPage ? meta.page + 1 : undefined,
        queryKey: ['teams', 'list', { league, search: debouncedSearch }],
    })
    /* eslint-enable perfectionist/sort-objects */

    const teams = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <>
            <SearchInput
                label="Search teams"
                onChange={setSearch}
                placeholder="Search Team"
                value={search}
            />
            <div className="w-full sm:w-[240px]">
                <AsyncSelect
                    loadOptions={async ({ limit, page, search }) => {
                        const result = await api.leagues({
                            limit,
                            page,
                            ...(search ? { search } : {}),
                        })

                        return {
                            data: result.data.map(item => ({
                                label: item.shortName || item.name,
                                value: item.slug,
                            })),
                            meta: result.meta,
                        }
                    }}
                    onChange={value => {
                        setLeague(typeof value === 'string' ? value : null)
                    }}
                    placeholder="League"
                    queryKey={['options', 'teams-leagues']}
                    startIcon={
                        <Icon className="w-[18px] h-[18px]" type="leagues" />
                    }
                    value={league}
                />
            </div>
        </>
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle="Professional esports organizations"
            title="Teams">
            {isLoading && teams.length === 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {Array.from({ length: 12 }).map((_, i) => (
                        <Skeleton
                            animationType="pulse"
                            className="flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4"
                            key={i}>
                            <div className="w-14 h-14 rounded-xl bg-white/5" />
                            <div className="h-4 w-20 rounded bg-white/5" />
                            <div className="h-3 w-16 rounded bg-white/5 mt-auto" />
                        </Skeleton>
                    ))}
                </div>
            )}

            {teams.length > 0 && (
                <VirtualGrid
                    columns={GRID_COLUMNS}
                    estimateRowSize={176}
                    gap={12}
                    items={teams}
                    renderItem={team => (
                        <Link
                            className="group flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all h-full"
                            to={`/teams/${team.slug}`}>
                            <div className="w-14 h-14 flex items-center justify-center flex-shrink-0">
                                {team.logo ? (
                                    <img
                                        alt={team.name}
                                        className="w-14 h-14 object-contain group-hover:scale-110 transition-transform"
                                        referrerPolicy="no-referrer"
                                        src={getTeamLogo(team.logo)}
                                    />
                                ) : (
                                    <div className="w-14 h-14 rounded-xl bg-white/5 flex items-center justify-center">
                                        <Icon
                                            className="w-7 h-7 text-white/15"
                                            type="teams"
                                        />
                                    </div>
                                )}
                            </div>
                            <span className="text-[13px] font-bold text-center truncate w-full leading-tight">
                                {team.name}
                            </span>
                            <div className="flex items-center gap-1 w-full justify-center min-w-0 mt-auto">
                                <Icon
                                    className="w-3 h-3 text-white/30 flex-shrink-0"
                                    type="leagues"
                                />
                                <span className="text-3xs font-medium text-white/50 truncate">
                                    {team.leagues[0]?.name ?? 'No League'}
                                </span>
                            </div>
                        </Link>
                    )}
                />
            )}

            {teams.length === 0 && !isLoading && (
                <EmptyState icon="teams" message="No teams found" />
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
