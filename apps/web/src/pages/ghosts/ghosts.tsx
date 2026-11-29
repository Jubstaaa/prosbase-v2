import { Skeleton } from '@heroui/react'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { OptionSelect } from '@/components/filters/option-select.tsx'
import { RegionToggleGroup } from '@/components/filters/region-toggle-group.tsx'
import { SearchInput } from '@/components/filters/search-input.tsx'
import { Icon } from '@/components/icons.tsx'
import { RegionIcon } from '@/components/lol/region-icon.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { LoadMore } from '@/components/ui/load-more.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { VirtualGrid } from '@/components/ui/virtual-grid.tsx'
import { api, type ApiResult } from '@/lib/api.ts'
import { formatRank, winRate } from '@/lib/format.ts'
import { getRankImage } from '@/lib/images.ts'
import { useUrlParam, useUrlSearchText } from '@/lib/url-state.ts'
import { GhostIcon } from '@/pages/ghosts/ghost-icon.tsx'

const GRID_COLUMNS = { default: 1, md: 3 }

const REGION_OPTIONS = [
    { label: 'All Regions', value: '' },
    ...SUMMONER_REGIONS.map(r => ({ label: r.name, value: r.code })),
]

export function GhostsPage() {
    const search = useUrlSearchText('search', 700)
    const [regionParam, setRegionParam] = useUrlParam('region')
    const region =
        REGION_OPTIONS.find(option => option.value === regionParam)?.value ?? ''
    const setRegion = (next: string) => {
        setRegionParam(next || null)
    }

    const filters: { region?: string; search?: string } = {}
    if (search.committed) filters.search = search.committed
    if (region) filters.region = region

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
            api.ghosts({ ...filters, limit: 9, page: pageParam }),
        initialPageParam: 1,
        getNextPageParam: ({ meta }) =>
            meta.hasNextPage ? meta.page + 1 : undefined,
        queryKey: ['ghosts', 'list', filters],
    })
    /* eslint-enable perfectionist/sort-objects */

    const items = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <div className="w-full flex flex-col gap-2.5">
            <RegionToggleGroup
                onChange={next => {
                    setRegion(next ?? '')
                }}
                value={region || null}
            />
            <div className="flex items-center gap-2.5">
                <SearchInput
                    label="Search summoners"
                    onChange={search.setText}
                    placeholder="Search Summoner"
                    value={search.text}
                />
                <OptionSelect
                    className="w-44 lg:hidden"
                    label="Region"
                    onChange={next => {
                        setRegion(next ?? '')
                    }}
                    options={REGION_OPTIONS}
                    placeholder="All Regions"
                    value={region}
                />
            </div>
        </div>
    )

    return (
        <PageContent
            filters={filterContent}
            freshness={data?.pages[0]?.meta.freshness ?? null}
            subtitle="Unregistered high-elo accounts detected in pro games"
            title="Ghost Players">
            {isLoading && items.length === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                        <GhostSkeleton key={i} />
                    ))}
                </div>
            )}

            {items.length > 0 && (
                <VirtualGrid
                    columns={GRID_COLUMNS}
                    estimateRowSize={160}
                    gap={12}
                    items={items}
                    renderItem={item => <Ghost item={item} />}
                />
            )}

            {items.length === 0 && !isLoading && (
                <EmptyState icon="ghosts" message="No ghost players found" />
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

function Ghost({ item }: { item: ApiResult<'ghosts'>['data'][number] }) {
    const wins = item.wins ?? 0
    const losses = item.losses ?? 0
    const total = wins + losses

    return (
        <div className="relative p-4 flex flex-col bg-pb-graymid rounded-xl border border-white/5 overflow-hidden h-full">
            <div className="absolute right-0 top-1 z-0 pointer-events-none">
                <GhostIcon className="w-36 h-36 text-white/[0.03]" />
            </div>

            <div className="flex gap-3 pb-3 border-b border-white/5 z-10 items-center min-w-0">
                <div className="flex gap-3 items-center min-w-0 flex-1">
                    {item.rank ? (
                        <img
                            alt={item.rank}
                            className="w-10 h-10 object-contain flex-shrink-0"
                            referrerPolicy="no-referrer"
                            src={getRankImage(item.rank)}
                        />
                    ) : (
                        <div className="w-10 h-10 flex-shrink-0" />
                    )}
                    <div className="flex flex-col min-w-0">
                        <span className="text-sm font-bold truncate">
                            {item.gameName}#{item.tagLine}
                        </span>
                        <span className="text-2xs text-white/50">
                            {formatRank(item.rank)}
                        </span>
                    </div>
                </div>
                {item.region.code && (
                    <RegionIcon
                        className="h-5 w-5 flex-shrink-0"
                        region={item.region.code}
                    />
                )}
            </div>

            <div className="flex pt-3 items-center z-10 gap-3">
                <div className="flex gap-0 flex-1 min-w-0">
                    <div className="flex flex-col gap-1 flex-1 min-w-0">
                        <span className="text-3xs text-white/50 uppercase">
                            ELO
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                            {item.leaguePoints} LP
                        </span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0 border-l border-white/5 pl-3">
                        <span className="text-3xs text-white/50 uppercase">
                            W/L
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                            {wins}/{losses}
                        </span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0 border-l border-white/5 pl-3">
                        <span className="text-3xs text-white/50 uppercase">
                            WR
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                            {total > 0 ? winRate(wins, losses) : '—'}
                        </span>
                    </div>
                </div>
                <Link
                    aria-label={`Submit ${item.gameName}#${item.tagLine} as a pro player`}
                    className="flex w-8 h-8 bg-brand-500 hover:bg-brand-600 rounded-lg justify-center items-center z-20 flex-shrink-0 transition-colors"
                    to={`/create-profile?ghost_name=${encodeURIComponent(item.gameName + '#' + item.tagLine)}`}>
                    <Icon
                        aria-hidden
                        className="w-3 h-3 fill-white"
                        type="plus"
                    />
                </Link>
            </div>
        </div>
    )
}

function GhostSkeleton() {
    return (
        <Skeleton
            animationType="pulse"
            className="relative p-4 flex flex-col bg-pb-graymid rounded-xl border border-white/5 overflow-hidden">
            <div className="flex gap-3 pb-3 border-b border-white/5 items-center">
                <div className="w-10 h-10 rounded bg-white/5" />
                <div className="flex flex-col gap-1.5 flex-1">
                    <div className="h-3 w-3/4 bg-white/5 rounded" />
                    <div className="h-2 w-1/2 bg-white/5 rounded" />
                </div>
            </div>
            <div className="flex pt-3 gap-3">
                <div className="flex flex-1 gap-0">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div className="flex flex-col gap-1.5 flex-1" key={i}>
                            <div className="h-2 w-8 bg-white/5 rounded" />
                            <div className="h-3 w-10 bg-white/5 rounded" />
                        </div>
                    ))}
                </div>
                <div className="w-8 h-8 bg-brand-500/50 rounded-lg" />
            </div>
        </Skeleton>
    )
}
