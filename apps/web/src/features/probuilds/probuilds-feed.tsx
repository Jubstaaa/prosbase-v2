import type { ProbuildListRow, ProbuildQuery } from '@prosbase/shared/player'

import { Spinner } from '@heroui/react'
import { ROLES } from '@prosbase/shared/constants'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { DdragonRuneTree } from '@/lib/lol/ddragon.ts'

import { DataFreshness } from '@/components/shared/data-freshness.tsx'
import { EmptyState } from '@/components/shared/empty-state.tsx'
import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { LoadMore } from '@/components/shared/load-more.tsx'
import { VirtualList } from '@/components/shared/virtual-list.tsx'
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

interface FeedBodyProps {
    emptyMessage: string
    isError: boolean
    isPending: boolean
    items: FeedItem[]
    onRetry: () => void
    runes: DdragonRuneTree[]
    useVirtualList: boolean
}

type FeedItem = ProbuildListRow

interface FilterOptions {
    baseFilters: ProbuildQuery
    filtersInUrl: boolean
    onPatchChange: ((patch: null | string) => void) | undefined
    patches: string[] | undefined
}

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
    const { data: runes } = useRunes()

    const { data: patches, isPending: isPatchesPending } = useQuery(
        probuildQueries.patches()
    )

    const { filters, handleFilterChange } = useProbuildFilters({
        baseFilters,
        filtersInUrl,
        onPatchChange,
        patches,
    })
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
            <FilterBar filterVariant={filterVariant}>{filterContent}</FilterBar>

            <DataFreshness freshness={freshness} />

            <FeedBody
                emptyMessage={emptyMessage}
                isError={isError}
                isPending={isPending}
                items={items}
                onRetry={() => void refetch()}
                runes={runes ?? []}
                useVirtualList={useVirtualList}
            />

            <LoadMore
                failed={isFetchNextPageError}
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
            />
        </div>
    )
}

function FeedBody({
    emptyMessage,
    isError,
    isPending,
    items,
    onRetry,
    runes,
    useVirtualList,
}: FeedBodyProps) {
    if (items.length === 0) {
        if (isError)
            return (
                <ErrorMessage
                    message="Failed to load builds."
                    onRetry={onRetry}
                />
            )
        if (isPending) {
            return (
                <div className="flex justify-center py-10">
                    <Spinner
                        className="size-5 text-brand-500"
                        color="current"
                    />
                </div>
            )
        }
        return <EmptyState icon="probuilds" message={emptyMessage} />
    }

    if (useVirtualList) {
        return (
            <VirtualList
                estimateSize={72}
                items={items}
                renderItem={build => (
                    <div className="pb-2.5">
                        <ProbuildRow build={build} runes={runes} />
                    </div>
                )}
            />
        )
    }

    return (
        <div className="flex flex-col gap-2.5">
            {items.map(build => (
                <ProbuildRow
                    build={build}
                    key={`${build.matchId}-${build.matchInfoId}`}
                    runes={runes}
                />
            ))}
        </div>
    )
}

function FilterBar({
    children,
    filterVariant,
}: {
    children: ReactNode
    filterVariant: 'card' | 'inline'
}) {
    if (filterVariant !== 'card') return children
    return (
        <div className="flex flex-col items-start rounded-2xl bg-pb-graymid border border-white/5 overflow-hidden">
            <div className="w-full flex flex-wrap p-3 lg:p-4 items-center gap-2.5">
                {children}
            </div>
        </div>
    )
}

function useProbuildFilters({
    baseFilters,
    filtersInUrl,
    onPatchChange,
    patches,
}: FilterOptions) {
    const [searchParams] = useSearchParams()
    const updateSearchParams = useSearchParamsUpdate()
    const [localFilters, setLocalFilters] = useState<ProbuildQuery>({})

    const filters: ProbuildQuery = {
        ...(filtersInUrl
            ? filtersFromAddress(searchParams, baseFilters)
            : localFilters),
        ...baseFilters,
    }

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

    return { filters, handleFilterChange }
}
