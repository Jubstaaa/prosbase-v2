import { useState, useCallback, useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { sortBy } from 'lodash-es'
import { SUMMONER_REGIONS } from '@prosbase/types'
import { api } from '@/lib/api.ts'
import { fetchChampions } from '@/lib/ddragon.ts'
import { cn } from '@/lib/utils.ts'
import { ErrorMessage } from '@/components/error-message.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { ProbuildRow, useRunes } from '@/components/probuild-row.tsx'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll.ts'

export function ProbuildsPage() {
    const [filters, setFilters] = useState<Record<string, any>>({})

    const { data: champData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const { data: runes } = useRunes()

    const champions = useMemo(
        () => sortBy(Object.values(champData ?? {}), 'name'),
        [champData],
    )

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['probuilds', filters],
        queryFn: ({ pageParam = 1 }) => api.probuilds({
            ...filters,
            page: String(pageParam),
            limit: '20',
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage.meta
            return meta.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const items = useMemo(() =>
        data?.pages.flatMap(page => page.data) ?? [],
    [data])

    const { ref } = useInfiniteScroll(fetchNextPage, hasNextPage, isFetchingNextPage)

    const handleFilterChange = useCallback((key: string, value: any) => {
        setFilters((prev) => {
            const next = { ...prev }
            if (value === undefined || value === '' || value === null) delete next[key]
            else next[key] = value
            return next
        })
    }, [])

    const roles = ['top', 'jungle', 'mid', 'bot', 'support']

    if (isError) return <ErrorMessage />

    const filterContent = (
        <>
            <select
                value={filters.championId ?? ''}
                onChange={(e) => handleFilterChange('championId', e.target.value)}
                className="bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer min-w-[140px]"
            >
                <option value="">All Champions</option>
                {champions.map((c) => (
                    <option key={c.key} value={c.key}>{c.name}</option>
                ))}
            </select>

            <div className="flex rounded-xl overflow-hidden border border-white/5">
                {roles.map((role) => (
                    <button
                        key={role}
                        onClick={() => handleFilterChange('role', filters.role === role ? null : role)}
                        className={cn(
                            'w-10 h-10 flex items-center justify-center opacity-60 transition-all',
                            filters.role === role ? 'bg-brand-500 opacity-100' : 'bg-pb-graydark hover:bg-pb-grayhover'
                        )}
                    >
                        <RoleIcon role={role} className="h-4 w-4" />
                    </button>
                ))}
            </div>

            <select
                value={filters.region ?? ''}
                onChange={(e) => handleFilterChange('region', e.target.value)}
                className="bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer min-w-[120px] ml-auto"
            >
                <option value="">All Regions</option>
                {[...SUMMONER_REGIONS].map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                ))}
            </select>
        </>
    )

    return (
        <PageContent
            title="Probuilds"
            subtitle="Latest builds from professional players"
            filters={filterContent}
        >
            {isLoading && (
                <div className="flex justify-center py-10">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}

            {items.length > 0 && (
                <VirtualList
                    items={items}
                    estimateSize={72}
                    renderItem={(build: any) => (
                        <div className="pb-2.5">
                            <ProbuildRow build={build} runes={runes ?? []} />
                        </div>
                    )}
                />
            )}

            {items.length === 0 && !isLoading && (
                <EmptyState message="No builds found" icon="probuilds" />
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
