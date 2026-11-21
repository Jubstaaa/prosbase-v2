import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { pentakillQueries } from './pentakills.queries.ts'
import { playerOptions } from '@/lib/player-options.ts'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { Icon } from '@/components/icons.tsx'
import { PentakillVideoGrid } from '@/components/pentakill-video-grid.tsx'
import { LoadMore } from '@/components/load-more.tsx'

export function PentakillsPage() {
    const [player, setPlayer] = useState<string | null>(null)

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isLoadingError, isFetchNextPageError, refetch } =
        useInfiniteQuery(pentakillQueries.list(player))

    const rows = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <div className="w-full lg:w-80">
            <AsyncSelect
                {...playerOptions}
                placeholder="Filter by player..."
                value={player}
                onChange={(value) => setPlayer(typeof value === 'string' ? value : null)}
                startIcon={<Icon type="pros" className="w-[18px] h-[18px]" />}
            />
        </div>
    )

    return (
        <PageContent title="Pentakills" subtitle="Pentakill highlight videos from pro players" filters={filterContent}>
            <PentakillVideoGrid rows={rows} isLoading={isLoading} showPlayer />

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}
