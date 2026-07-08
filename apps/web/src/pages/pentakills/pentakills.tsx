import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { getPlayerImage } from '@/lib/utils.ts'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { Icon } from '@/components/icons.tsx'
import { PentakillVideoGrid } from '@/components/pentakill-video-grid.tsx'
import { LoadMore } from '@/components/load-more.tsx'

export function PentakillsPage() {
    const [player, setPlayer] = useState<string | null>(null)

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['pentakill-videos', player],
        queryFn: ({ pageParam }) => api.pentakillVideos({
            player: player ?? undefined,
            page: pageParam,
            limit: 20,
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage?.meta
            return meta?.hasNextPage ? (meta.page ?? 1) + 1 : undefined
        },
    })

    const rows = useMemo(() =>
        data?.pages.flatMap(page => page.data) ?? [],
    [data])

    if (isError) return <ErrorMessage />

    const filterContent = (
        <div className="w-full lg:w-80">
            <AsyncSelect
                queryKey="pentakills-player"
                placeholder="Filter by player..."
                value={player}
                onChange={(value) => setPlayer(typeof value === 'string' ? value : null)}
                startIcon={<Icon type="pros" className="w-[18px] h-[18px]" />}
                loadOptions={async ({ search, limit }) => {
                    const result = await api.players({ search, limit })
                    const list = result?.data ?? result ?? []
                    return list.map((p: any) => ({
                        value: p.slug,
                        label: p.rosterName,
                        imageUrl: getPlayerImage(p.photo),
                    }))
                }}
            />
        </div>
    )

    return (
        <PageContent
            title="Pentakills"
            subtitle="Pentakill highlight videos from pro players"
            filters={filterContent}
        >
            <PentakillVideoGrid rows={rows} isLoading={isLoading} showPlayer />

            <LoadMore hasMore={hasNextPage} loading={isFetchingNextPage} onClick={() => fetchNextPage()} />
        </PageContent>
    )
}
