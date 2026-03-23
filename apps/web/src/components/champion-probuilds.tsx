import { useState, useCallback, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { SUMMONER_REGIONS } from '@prosbase/types'
import { api } from '@/lib/api.ts'
import { cn } from '@/lib/utils.ts'
import { EmptyState } from '@/components/empty-state.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { ProbuildRow, useRunes } from '@/components/probuild-row.tsx'

interface ChampionProbuildsProps {
    championId: string
}

export function ChampionProbuilds({ championId }: ChampionProbuildsProps) {
    const [filters, setFilters] = useState<Record<string, any>>({ championId })

    const { data: runes } = useRunes()

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
    } = useInfiniteQuery({
        queryKey: ['champion-probuilds', championId, filters],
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

    const handleFilterChange = useCallback((key: string, value: any) => {
        setFilters((prev) => {
            const next: Record<string, any> = { ...prev, championId }
            if (value === undefined || value === '' || value === null) delete next[key]
            else next[key] = value
            return next
        })
    }, [championId])

    const roles = ['top', 'jungle', 'mid', 'bot', 'support']

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-center gap-3 flex-wrap">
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
            </div>

            {isLoading && (
                <div className="flex justify-center py-10">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}

            <div className="flex flex-col gap-2.5">
                {items.map((build: any) => (
                    <ProbuildRow key={`${build.matchId}-${build.matchInfoId}`} build={build} runes={runes ?? []} />
                ))}
            </div>

            {items.length === 0 && !isLoading && (
                <EmptyState message="No builds found for this champion" icon="probuilds" />
            )}

            {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}

            {hasNextPage && !isFetchingNextPage && (
                <button
                    onClick={() => fetchNextPage()}
                    className="mx-auto bg-pb-graymid border border-white/5 text-white font-semibold text-sm px-8 h-10 rounded-xl hover:bg-pb-grayhover transition-colors"
                >
                    Load More
                </button>
            )}
        </div>
    )
}
