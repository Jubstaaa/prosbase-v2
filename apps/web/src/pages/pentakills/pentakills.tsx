import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { Icon } from '@/components/icons/icon.tsx'
import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { LoadMore } from '@/components/shared/load-more.tsx'
import { PageContent } from '@/components/shared/page-content.tsx'
import { PentakillVideoGrid } from '@/features/pentakills/pentakill-video-grid.tsx'
import { playerOptions } from '@/lib/lol/player-options.ts'

import { pentakillQueries } from './pentakills.queries.ts'

export function PentakillsPage() {
    const [player, setPlayer] = useState<null | string>(null)

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isFetchNextPageError,
        isLoading,
        isLoadingError,
        refetch,
    } = useInfiniteQuery(pentakillQueries.list(player))

    const rows = useMemo(
        () => data?.pages.flatMap(page => page.data) ?? [],
        [data]
    )

    if (isLoadingError) return <ErrorMessage onRetry={() => void refetch()} />

    const filterContent = (
        <div className="w-full lg:w-80">
            <AsyncSelect
                {...playerOptions}
                onChange={value => {
                    setPlayer(typeof value === 'string' ? value : null)
                }}
                placeholder="Filter by player..."
                startIcon={<Icon className="w-[18px] h-[18px]" type="pros" />}
                value={player}
            />
        </div>
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle="Pentakill highlight videos from pro players"
            title="Pentakills">
            <PentakillVideoGrid isLoading={isLoading} rows={rows} showPlayer />

            <LoadMore
                failed={isFetchNextPageError}
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
            />
        </PageContent>
    )
}
