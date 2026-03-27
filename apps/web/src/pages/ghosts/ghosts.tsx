import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'
import { getRankImage, formatRank } from '@/lib/utils.ts'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { Icon } from '@/components/icons.tsx'
import { cn } from '@/lib/utils.ts'
import { GhostIcon } from '@/components/ghost-icon.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll.ts'
import { SUMMONER_REGIONS } from '@prosbase/types'

const GRID_COLUMNS = { default: 1, md: 3 }

export function GhostsPage() {
    const [search, setSearch] = useState('')
    const [region, setRegion] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)

    const filters = useMemo(() => {
        const f: Record<string, any> = {}
        if (debouncedSearch) f.search = debouncedSearch
        if (region) f.region = region
        return f
    }, [debouncedSearch, region])

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['ghosts', filters],
        queryFn: ({ pageParam = 1 }) => api.ghosts({
            ...filters,
            page: String(pageParam),
            limit: '9',
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage.meta
            return meta?.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const items = useMemo(() =>
        data?.pages.flatMap(page => page.data) ?? [],
    [data])

    const { ref } = useInfiniteScroll(fetchNextPage, hasNextPage, isFetchingNextPage)

    if (isError) return <ErrorMessage />

    const filterContent = (
        <div className="w-full flex flex-col gap-2.5">
            <div className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark">
                <button
                    onClick={() => setRegion('')}
                    className={cn(
                        'flex flex-col items-center gap-1 text-[10px] font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                        region === '' && 'text-brand-500 !opacity-100',
                    )}
                >
                    <Icon type="leagues" className="h-5 w-5" />
                    ALL
                </button>
                {SUMMONER_REGIONS.map((r: any) => (
                    <button
                        key={r.code}
                        onClick={() => setRegion(region === r.code ? '' : r.code)}
                        className={cn(
                            'flex flex-col items-center gap-1 text-[10px] font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                            region === r.code && 'text-brand-500 !opacity-100',
                        )}
                    >
                        <span className="text-sm font-bold leading-5">{r.code.substring(0, 2)}</span>
                        {r.code}
                    </button>
                ))}
            </div>
            <div className="flex items-center gap-2.5">
                <input
                    type="text"
                    placeholder="Search Summoner"
                    className="flex-1 bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="lg:hidden bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer"
                >
                    <option value="">All Regions</option>
                    {SUMMONER_REGIONS.map((r: any) => (
                        <option key={r.code} value={r.code}>{r.name}</option>
                    ))}
                </select>
            </div>
        </div>
    )

    return (
        <PageContent
            title="Ghost Players"
            subtitle="Unregistered high-elo accounts detected in pro games"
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
                    renderItem={(item: any) => (
                        <Ghost item={item} />
                    )}
                />
            )}

            {items.length === 0 && !isLoading && (
                <EmptyState message="No ghost players found" icon="ghosts" />
            )}

            {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}
            <div ref={ref} className="h-1" />
        </PageContent>
    )
}

function Ghost({ item }: { item: any }) {
    const wins = parseInt(item.wins) || 0
    const losses = parseInt(item.losses) || 0
    const total = wins + losses

    return (
        <div className="relative p-4 flex flex-col bg-pb-graymid rounded-xl border border-white/5 overflow-hidden h-full">
            <div className="absolute right-0 top-1 z-0 pointer-events-none">
                <GhostIcon className="w-36 h-36 text-white/[0.03]" />
            </div>

            <div className="flex gap-3 pb-3 border-b border-white/5 z-10 items-center min-w-0">
                <div className="flex gap-3 items-center min-w-0 flex-1">
                    {item.rank ? (
                        <img referrerPolicy="no-referrer"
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
                        <span className="text-[11px] text-white/40">
                            {formatRank(item.rank)}
                        </span>
                    </div>
                </div>
                <span className="text-[10px] font-bold text-brand-500 flex-shrink-0">
                    {item.region?.code?.toUpperCase()}
                </span>
            </div>

            <div className="flex pt-3 items-center z-10 gap-3">
                <div className="flex gap-0 flex-1 min-w-0">
                    <div className="flex flex-col gap-1 flex-1 min-w-0">
                        <span className="text-[10px] text-white/40 uppercase">ELO</span>
                        <span className="text-xs font-bold tabular-nums">{item.leaguePoints} LP</span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0 border-l border-white/5 pl-3">
                        <span className="text-[10px] text-white/40 uppercase">W/L</span>
                        <span className="text-xs font-bold tabular-nums">{wins}/{losses}</span>
                    </div>
                    <div className="flex flex-col gap-1 flex-1 min-w-0 border-l border-white/5 pl-3">
                        <span className="text-[10px] text-white/40 uppercase">WR</span>
                        <span className="text-xs font-bold tabular-nums">
                            {total > 0 ? Math.floor((wins / total) * 100) + '%' : '—'}
                        </span>
                    </div>
                </div>
                <Link
                    to={`/create-profile?ghost_name=${encodeURIComponent(item.gameName + '#' + item.tagLine)}`}
                    className="flex w-8 h-8 bg-brand-500 hover:bg-brand-600 rounded-lg justify-center items-center z-20 flex-shrink-0 transition-colors"
                >
                    <Icon type="plus" className="w-3 h-3 fill-white" />
                </Link>
            </div>
        </div>
    )
}

function GhostSkeleton() {
    return (
        <div className="relative p-4 flex flex-col bg-pb-graymid rounded-xl border border-white/5 overflow-hidden animate-pulse">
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
        </div>
    )
}
