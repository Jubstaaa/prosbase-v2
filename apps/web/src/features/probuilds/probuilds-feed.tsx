import type { ProbuildQuery } from '@prosbase/shared/player'

import { Spinner } from '@heroui/react'
import { ROLES } from '@prosbase/shared/constants'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import { DataFreshness } from '@/components/ui/data-freshness.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { LoadMore } from '@/components/ui/load-more.tsx'
import { VirtualList } from '@/components/ui/virtual-list.tsx'
import { ProbuildRow } from '@/features/probuilds/probuild-row.tsx'
import { probuildQueries } from '@/features/probuilds/probuilds.queries.ts'
import { sortByMostRecentlyEnded } from '@/lib/lol/match-ended-at.ts'
import { useChampions, useRunes } from '@/lib/lol/use-ddragon.ts'
import { useSearchParamsUpdate } from '@/lib/url-state.ts'

import {
    applyFilterChoice,
    filtersFromAddress,
    type ProbuildFilterKey,
} from './probuilds-feed.utils.ts'
import { ProbuildsFilters } from './probuilds-filters.tsx'

interface ProbuildsFeedProps {
    baseFilters?: ProbuildQuery | undefined
    emptyMessage: string

    filtersInUrl?: boolean
    filterVariant?: 'card' | 'inline'

    onPatchChange?: ((patch: null | string) => void) | undefined
    showChampionFilter?: boolean
    useVirtualList?: boolean
}

export function ProbuildsFeed({
    baseFilters = {},
    emptyMessage,
    filtersInUrl = false,
    filterVariant = 'inline',
    onPatchChange,
    showChampionFilter = true,
    useVirtualList = false,
}: ProbuildsFeedProps) {
    const [searchParams] = useSearchParams()
    const updateSearchParams = useSearchParamsUpdate()
    const [localFilters, setLocalFilters] = useState<ProbuildQuery>({})

    const filters: ProbuildQuery = {
        ...(filtersInUrl
            ? filtersFromAddress(searchParams, baseFilters)
            : localFilters),
        ...baseFilters,
    }
    const { data: runes } = useRunes()

    const { data: patches, isPending: isPatchesPending } = useQuery(
        probuildQueries.patches()
    )

    const patch = filters.patch ?? patches?.[0]
    const currentRole = ROLES.find(role => role === filters.role) ?? null

    const { data: champData } = useChampions({ enabled: showChampionFilter })

    const champions = useMemo(
        () =>
            Object.values(champData ?? {}).sort((a, b) =>
                a.name.localeCompare(b.name)
            ),
        [champData]
    )

    const handleFilterChange = useCallback(
        (key: ProbuildFilterKey, value: null | string | string[]) => {
            let chosen =
                typeof value === 'string' && value !== '' ? value : null

            if (key === 'patch' && chosen === patches?.[0]) chosen = null
            if (key === 'patch' && onPatchChange) {
                onPatchChange(chosen)
                return
            }
            if (filtersInUrl) {
                updateSearchParams(next => {
                    if (chosen) next.set(key, chosen)
                    else next.delete(key)
                })
                return
            }
            setLocalFilters(prev => applyFilterChoice(prev, key, chosen))
        },
        [filtersInUrl, onPatchChange, patches, updateSearchParams]
    )

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isError,
        isFetchingNextPage,
        isFetchNextPageError,
        isPending,
        refetch,
    } = useInfiniteQuery({
        ...probuildQueries.list({
            ...filters,
            ...(patch === undefined ? {} : { patch }),
        }),
        enabled: patch !== undefined || !isPatchesPending,
    })

    const items = useMemo(
        () =>
            sortByMostRecentlyEnded(
                data?.pages.flatMap(page => page.data) ?? []
            ),
        [data]
    )

    const freshness = data?.pages[0]?.meta.freshness ?? null

    const filterContent = (
        <ProbuildsFilters
            champions={champions}
            currentRole={currentRole}
            filters={filters}
            lockedPlayer={baseFilters.playerSlug !== undefined}
            onChange={handleFilterChange}
            patch={patch}
            patches={patches}
            showChampionFilter={showChampionFilter}
        />
    )

    return (
        <div className="flex flex-col gap-4">
            {filterVariant === 'card' ? (
                <div className="flex flex-col items-start rounded-2xl bg-pb-graymid border border-white/5 overflow-hidden">
                    <div className="w-full flex flex-wrap p-3 lg:p-4 items-center gap-2.5">
                        {filterContent}
                    </div>
                </div>
            ) : (
                filterContent
            )}

            <DataFreshness freshness={freshness} />

            {isError && items.length === 0 ? (
                <ErrorMessage
                    message="Failed to load builds."
                    onRetry={() => void refetch()}
                />
            ) : isPending && items.length === 0 ? (
                <div className="flex justify-center py-10">
                    <Spinner
                        className="size-5 text-brand-500"
                        color="current"
                    />
                </div>
            ) : items.length === 0 ? (
                <EmptyState icon="probuilds" message={emptyMessage} />
            ) : useVirtualList ? (
                <VirtualList
                    estimateSize={72}
                    items={items}
                    renderItem={build => (
                        <div className="pb-2.5">
                            <ProbuildRow build={build} runes={runes ?? []} />
                        </div>
                    )}
                />
            ) : (
                <div className="flex flex-col gap-2.5">
                    {items.map(build => (
                        <ProbuildRow
                            build={build}
                            key={`${build.matchId}-${build.matchInfoId}`}
                            runes={runes ?? []}
                        />
                    ))}
                </div>
            )}

            <LoadMore
                failed={isFetchNextPageError}
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
            />
        </div>
    )
}
