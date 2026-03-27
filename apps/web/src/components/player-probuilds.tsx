import { useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { fetchChampions } from '@/lib/ddragon.ts'
import { EmptyState } from '@/components/empty-state.tsx'
import { ProbuildRow, useRunes } from '@/components/probuild-row.tsx'

interface PlayerProbuildsProps {
    playerSlug: string
}

export function PlayerProbuilds({ playerSlug }: PlayerProbuildsProps) {
    const [championId, setChampionId] = useState('')
    const { data: runes } = useRunes()
    const { data: champions } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const championOptions = useMemo(() => {
        if (!champions) return []

        return Object.values(champions)
            .sort((a: any, b: any) => a.name.localeCompare(b.name))
            .map((champion: any) => ({
                id: String(champion.key),
                name: champion.name,
            }))
    }, [champions])

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
    } = useInfiniteQuery({
        queryKey: ['player-probuilds', playerSlug, championId],
        queryFn: ({ pageParam = 1 }) => api.probuilds({
            playerSlug,
            ...(championId ? { championId } : {}),
            page: String(pageParam),
            limit: '20',
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage.meta
            return meta?.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const items = data?.pages.flatMap((page) => page.data) ?? []

    if (isLoading) {
        return (
            <div className="flex justify-center py-12">
                <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    if (items.length === 0) {
        return (
            <div className="flex flex-col gap-4">
                <ProbuildFilters
                    championId={championId}
                    onChampionChange={setChampionId}
                    options={championOptions}
                />
                <EmptyState message="No probuilds found for this player" icon="probuilds" />
            </div>
        )
    }

    return (
        <div className="flex flex-col gap-2.5">
            <ProbuildFilters
                championId={championId}
                onChampionChange={setChampionId}
                options={championOptions}
            />

            {items.map((build: any) => (
                <ProbuildRow key={`${build.matchId}-${build.matchInfoId}`} build={build} runes={runes ?? []} />
            ))}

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

function ProbuildFilters({
    championId,
    onChampionChange,
    options,
}: {
    championId: string
    onChampionChange: (value: string) => void
    options: Array<{ id: string; name: string }>
}) {
    return (
        <div className="flex items-center gap-3">
            <select
                value={championId}
                onChange={(e) => onChampionChange(e.target.value)}
                className="bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer"
            >
                <option value="">All Champions</option>
                {options.map((option) => (
                    <option key={option.id} value={option.id}>{option.name}</option>
                ))}
            </select>
        </div>
    )
}
