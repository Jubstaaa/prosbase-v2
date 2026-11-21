import { useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useUrlParam, useUrlSearchText } from '@/lib/url-state.ts'
import { api, type ApiResult } from '@/lib/api.ts'
import { getRankImage } from '@/lib/images.ts'
import { formatRank, winRate } from '@/lib/format.ts'
import { SearchInput } from '@/components/search-input.tsx'
import { OptionSelect } from '@/components/option-select.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { Icon } from '@/components/icons.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { GhostIcon } from '@/pages/ghosts/ghost-icon.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { Skeleton, ToggleButton, ToggleButtonGroup } from '@heroui/react'

const GRID_COLUMNS = { default: 1, md: 3 }

const REGION_OPTIONS = [{ value: '', label: 'All Regions' }, ...SUMMONER_REGIONS.map((r) => ({ value: r.code, label: r.name }))]

export function GhostsPage() {
    const search = useUrlSearchText('search', 700)
    const [regionParam, setRegionParam] = useUrlParam('region')
    const region = REGION_OPTIONS.find((option) => option.value === regionParam)?.value ?? ''
    const setRegion = (next: string) => setRegionParam(next || null)

    const filters: { search?: string; region?: string } = {}
    if (search.committed) filters.search = search.committed
    if (region) filters.region = region

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery({
            queryKey: ['ghosts', 'list', filters],
            queryFn: ({ pageParam }) => api.ghosts({ ...filters, page: pageParam, limit: 9 }),
            initialPageParam: 1,
            getNextPageParam: ({ meta }) => (meta.hasNextPage ? meta.page + 1 : undefined),
        })

    const items = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <div className="w-full flex flex-col gap-2.5">
            <ToggleButtonGroup
                aria-label="Region"
                selectionMode="single"
                selectedKeys={[region]}
                onSelectionChange={(keys) => setRegion(REGION_OPTIONS.find((option) => keys.has(option.value))?.value ?? '')}
                className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark"
            >
                {REGION_OPTIONS.map((option) => (
                    <ToggleButton
                        key={option.value}
                        id={option.value}
                        className="flex h-auto min-w-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-500 data-[selected=true]:bg-transparent data-[selected=true]:text-brand-500"
                    >
                        {option.value ? (
                            <RegionIcon region={option.value} alt="" className="h-5 w-5" />
                        ) : (
                            <Icon type="leagues" className="h-5 w-5" />
                        )}
                        {option.value || 'ALL'}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <div className="flex items-center gap-2.5">
                <SearchInput label="Search summoners" placeholder="Search Summoner" value={search.text} onChange={search.setText} />
                <OptionSelect
                    label="Region"
                    placeholder="All Regions"
                    options={REGION_OPTIONS}
                    value={region}
                    onChange={(next) => setRegion(next ?? '')}
                    className="w-44 lg:hidden"
                />
            </div>
        </div>
    )

    return (
        <PageContent
            title="Ghost Players"
            subtitle="Unregistered high-elo accounts detected in pro games"
            freshness={data?.pages[0]?.meta?.freshness ?? null}
            filters={filterContent}
        >
            {isLoading && items.length === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                        <GhostSkeleton key={i} />
                    ))}
                </div>
            )}

            {items.length > 0 && (
                <VirtualGrid
                    items={items}
                    columns={GRID_COLUMNS}
                    estimateRowSize={160}
                    gap={12}
                    renderItem={(item) => <Ghost item={item} />}
                />
            )}

            {items.length === 0 && !isLoading && <EmptyState message="No ghost players found" icon="ghosts" />}

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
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
                            referrerPolicy="no-referrer"
                            src={getRankImage(item.rank)}
                            className="w-10 h-10 object-contain flex-shrink-0"
                            alt={item.rank}
                        />
                    ) : (
                        <div className="w-10 h-10 flex-shrink-0" />
                    )}
                    <div className="flex flex-col min-w-0">
                        <span className="text-sm font-bold truncate">
                            {item.gameName}#{item.tagLine}
                        </span>
                        <span className="text-2xs text-white/50">{formatRank(item.rank)}</span>
                    </div>
                </div>
                {item.region?.code && <RegionIcon region={item.region.code} className="h-5 w-5 flex-shrink-0" />}
            </div>

            <div className="flex pt-3 items-center z-10 gap-3">
                <div className="flex gap-0 flex-1 min-w-0">
                    <div className="flex flex-col gap-1 flex-1 min-w-0">
                        <span className="text-3xs text-white/50 uppercase">ELO</span>
                        <span className="text-xs font-bold tabular-nums">{item.leaguePoints} LP</span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0 border-l border-white/5 pl-3">
                        <span className="text-3xs text-white/50 uppercase">W/L</span>
                        <span className="text-xs font-bold tabular-nums">
                            {wins}/{losses}
                        </span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0 border-l border-white/5 pl-3">
                        <span className="text-3xs text-white/50 uppercase">WR</span>
                        <span className="text-xs font-bold tabular-nums">{total > 0 ? winRate(wins, losses) : '—'}</span>
                    </div>
                </div>
                <Link
                    to={`/create-profile?ghost_name=${encodeURIComponent(item.gameName + '#' + item.tagLine)}`}
                    aria-label={`Submit ${item.gameName}#${item.tagLine} as a pro player`}
                    className="flex w-8 h-8 bg-brand-500 hover:bg-brand-600 rounded-lg justify-center items-center z-20 flex-shrink-0 transition-colors"
                >
                    <Icon type="plus" className="w-3 h-3 fill-white" aria-hidden />
                </Link>
            </div>
        </div>
    )
}

function GhostSkeleton() {
    return (
        <Skeleton
            animationType="pulse"
            className="relative p-4 flex flex-col bg-pb-graymid rounded-xl border border-white/5 overflow-hidden"
        >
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
                        <div key={i} className="flex flex-col gap-1.5 flex-1">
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
