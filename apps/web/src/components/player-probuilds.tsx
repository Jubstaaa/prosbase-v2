import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { EmptyState } from '@/components/empty-state.tsx'
import { ProbuildRow, useRunes } from '@/components/probuild-row.tsx'

interface PlayerProbuildsProps {
    playerSlug: string
}

export function PlayerProbuilds({ playerSlug }: PlayerProbuildsProps) {
    const { data: runes } = useRunes()

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
    } = useInfiniteQuery({
        queryKey: ['player-probuilds', playerSlug],
        queryFn: ({ pageParam = 1 }) => api.probuilds({
            playerSlug,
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
        return <EmptyState message="No probuilds found for this player" icon="probuilds" />
    }

    return (
        <div className="flex flex-col gap-2.5">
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
