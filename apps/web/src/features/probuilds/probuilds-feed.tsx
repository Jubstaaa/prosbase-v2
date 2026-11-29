import type { ProbuildQuery } from '@prosbase/shared'

import { Spinner } from '@heroui/react'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { OptionSelect } from '@/components/filters/option-select.tsx'
import { RegionToggleGroup } from '@/components/filters/region-toggle-group.tsx'
import { RoleToggleGroup } from '@/components/filters/role-toggle-group.tsx'
import { Icon } from '@/components/icons.tsx'
import { DataFreshness } from '@/components/ui/data-freshness.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { LoadMore } from '@/components/ui/load-more.tsx'
import { VirtualList } from '@/components/ui/virtual-list.tsx'
import { ProbuildRow } from '@/features/probuilds/probuild-row.tsx'
import { probuildQueries } from '@/features/probuilds/probuilds.queries.ts'
import { dd } from '@/lib/lol/ddragon.ts'
import { matchEndedAt } from '@/lib/lol/match-ended-at.ts'
import { playerOptions } from '@/lib/lol/player-options.ts'
import { useChampions, useRunes } from '@/lib/lol/use-ddragon.ts'
import { useSearchParamsUpdate } from '@/lib/url-state.ts'

type ProbuildFilterKey = Exclude<keyof ProbuildQuery, 'cursor' | 'limit'>

const RANKS = [
    { label: 'Challenger', value: 'CHALLENGER' },
    { label: 'Grandmaster+', value: 'GRANDMASTER' },
    { label: 'Master+', value: 'MASTER' },
    { label: 'Diamond+', value: 'DIAMOND' },
    { label: 'Emerald+', value: 'EMERALD' },
    { label: 'Platinum+', value: 'PLATINUM' },
    { label: 'Gold+', value: 'GOLD' },
    { label: 'Silver+', value: 'SILVER' },
    { label: 'Bronze+', value: 'BRONZE' },
    { label: 'Iron+', value: 'IRON' },
] as const

const REGION_CODES = SUMMONER_REGIONS.map(region => region.code)

const REGION_OPTIONS = [
    { label: 'All Regions', value: '' },
    ...SUMMONER_REGIONS.map(region => ({
        label: region.name,
        value: region.code,
    })),
]

const RANK_OPTIONS = [{ label: 'Any rank', value: '' }, ...RANKS]
const RANK_VALUES: ReadonlySet<string> = new Set(RANKS.map(rank => rank.value))
const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

const ADDRESS_FILTERS: Record<ProbuildFilterKey, (value: string) => boolean> = {
    championId: value => /^\d+$/.test(value),
    patch: value => PATCH_PATTERN.test(value),
    playerSlug: value => value.trim() !== '',
    rank: value => RANK_VALUES.has(value),
    region: value => (REGION_CODES as readonly string[]).includes(value),
    role: value => (ROLES as readonly string[]).includes(value),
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
            setLocalFilters(prev => {
                const next = { ...prev }
                if (chosen) next[key] = chosen
                else Reflect.deleteProperty(next, key)
                return next
            })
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
            (data?.pages.flatMap(page => page.data) ?? [])
                .slice()
                .sort(
                    (a, b) =>
                        matchEndedAt(
                            b.gameStartTime,
                            b.gameDurationMinutes,
                            b.gameDurationSeconds
                        ).getTime() -
                        matchEndedAt(
                            a.gameStartTime,
                            a.gameDurationMinutes,
                            a.gameDurationSeconds
                        ).getTime()
                ),
        [data]
    )

    const freshness = data?.pages[0]?.meta.freshness ?? null

    const filterContent = (
        <div className="w-full flex flex-col gap-2.5">
            <RegionToggleGroup
                onChange={region => {
                    handleFilterChange('region', region)
                }}
                value={filters.region ?? null}
            />

            <div className="flex w-full flex-wrap items-center gap-2.5">
                {baseFilters.playerSlug === undefined && (
                    <AsyncSelect
                        {...playerOptions}
                        className="w-full lg:flex-[1_1_32%]"
                        onChange={value => {
                            handleFilterChange('playerSlug', value)
                        }}
                        placeholder="Select Player"
                        startIcon={
                            <Icon className="w-[18px] h-[18px]" type="search" />
                        }
                        value={filters.playerSlug ?? null}
                    />
                )}

                {showChampionFilter && (
                    <AsyncSelect
                        className="w-full lg:flex-[1_1_32%]"
                        loadOptions={({ search }) => {
                            const q = search.trim().toLowerCase()
                            return champions
                                .filter(
                                    champion =>
                                        !q ||
                                        champion.name.toLowerCase().includes(q)
                                )
                                .map(champion => ({
                                    imageUrl: dd.images.champion(
                                        champion.image.full
                                    ),
                                    label: champion.name,
                                    value: champion.key,
                                }))
                        }}
                        onChange={value => {
                            handleFilterChange('championId', value)
                        }}
                        placeholder="All Champions"
                        queryKey={['options', 'champions']}
                        startIcon={
                            <Icon
                                className="w-[18px] h-[18px]"
                                type="champions"
                            />
                        }
                        value={filters.championId ?? null}
                    />
                )}

                <RoleToggleGroup
                    onChange={role => {
                        handleFilterChange('role', role)
                    }}
                    value={currentRole}
                />

                <AsyncSelect
                    className="w-full lg:flex-[1_1_32%]"
                    loadOptions={({ search }) => {
                        const q = search.trim().toLowerCase()
                        return (patches ?? [])
                            .filter(
                                patch => !q || patch.toLowerCase().includes(q)
                            )
                            .map(patch => ({ label: patch, value: patch }))
                    }}
                    onChange={value => {
                        handleFilterChange('patch', value)
                    }}
                    placeholder="Patch"
                    queryKey={['options', 'probuild-patches', patches]}
                    startIcon={
                        <Icon className="w-[18px] h-[18px]" type="patch" />
                    }
                    value={patch ?? null}
                />

                <OptionSelect
                    className="w-full lg:flex-[1_1_32%]"
                    label="Rank"
                    onChange={next => {
                        handleFilterChange('rank', next || null)
                    }}
                    options={RANK_OPTIONS}
                    placeholder="Select rank"
                    startIcon={
                        <Icon className="w-[18px] h-[18px]" type="rank" />
                    }
                    value={
                        RANK_OPTIONS.find(rank => rank.value === filters.rank)
                            ?.value ?? ''
                    }
                />

                <OptionSelect
                    className="lg:hidden"
                    label="Region"
                    onChange={next => {
                        handleFilterChange('region', next || null)
                    }}
                    options={REGION_OPTIONS}
                    placeholder="All Regions"
                    value={filters.region ?? ''}
                />
            </div>
        </div>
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

function filtersFromAddress(
    searchParams: URLSearchParams,
    ignored: ProbuildQuery
): ProbuildQuery {
    const filters: ProbuildQuery = {}
    for (const [key, isValid] of Object.entries(ADDRESS_FILTERS) as [
        ProbuildFilterKey,
        (value: string) => boolean,
    ][]) {
        const value = searchParams.get(key)
        if (value && isValid(value) && ignored[key] === undefined)
            filters[key] = value
    }
    return filters
}
