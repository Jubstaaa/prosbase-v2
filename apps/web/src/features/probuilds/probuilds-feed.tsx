import { useSearchParams } from 'react-router'
import { useCallback, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared'
import { playerOptions } from '@/lib/player-options.ts'
import { dd } from '@/lib/ddragon.ts'
import { useChampions, useRunes } from '@/lib/use-ddragon.ts'
import { matchEndedAt } from '@/lib/match-ended-at.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import { OptionSelect } from '@/components/option-select.tsx'
import { DataFreshness } from '@/components/data-freshness.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { RoleToggleGroup } from '@/components/role-toggle-group.tsx'
import { exclusiveSelection } from '@/components/toggle-selection.ts'
import { RegionIcon } from '@/components/region-icon.tsx'
import { ProbuildRow } from '@/features/probuilds/probuild-row.tsx'
import { probuildQueries } from '@/features/probuilds/probuilds.queries.ts'
import { VirtualList } from '@/components/virtual-list.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import type { ProbuildQuery } from '@prosbase/shared'
import { Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react'

type ProbuildFilterKey = Exclude<keyof ProbuildQuery, 'cursor' | 'limit'>

const RANKS = [
    { value: 'CHALLENGER', label: 'Challenger' },
    { value: 'GRANDMASTER', label: 'Grandmaster+' },
    { value: 'MASTER', label: 'Master+' },
    { value: 'DIAMOND', label: 'Diamond+' },
    { value: 'EMERALD', label: 'Emerald+' },
    { value: 'PLATINUM', label: 'Platinum+' },
    { value: 'GOLD', label: 'Gold+' },
    { value: 'SILVER', label: 'Silver+' },
    { value: 'BRONZE', label: 'Bronze+' },
    { value: 'IRON', label: 'Iron+' },
] as const

const REGION_CODES = SUMMONER_REGIONS.map((region) => region.code)
const REGION_BUTTON_CLASS =
    'flex h-auto min-w-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-500 data-[selected=true]:bg-transparent data-[selected=true]:text-brand-500'

const REGION_OPTIONS = [
    { value: '', label: 'All Regions' },
    ...SUMMONER_REGIONS.map((region) => ({ value: region.code, label: region.name })),
]

const RANK_OPTIONS = [{ value: '', label: 'Any rank' }, ...RANKS]
const RANK_VALUES: readonly string[] = RANKS.map((rank) => rank.value)
const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

// A shared or hand-edited link may carry anything; only values the feed offers are applied.
const ADDRESS_FILTERS: Record<ProbuildFilterKey, (value: string) => boolean> = {
    championId: (value) => /^\d+$/.test(value),
    playerSlug: (value) => value.trim() !== '',
    rank: (value) => RANK_VALUES.includes(value),
    role: (value) => (ROLES as readonly string[]).includes(value),
    region: (value) => (REGION_CODES as readonly string[]).includes(value),
    patch: (value) => PATCH_PATTERN.test(value),
}

function filtersFromAddress(searchParams: URLSearchParams, ignored: ProbuildQuery): ProbuildQuery {
    const filters: ProbuildQuery = {}
    for (const [key, isValid] of Object.entries(ADDRESS_FILTERS) as [ProbuildFilterKey, (value: string) => boolean][]) {
        const value = searchParams.get(key)
        if (value && isValid(value) && ignored[key] === undefined) filters[key] = value
    }
    return filters
}

interface ProbuildsFeedProps {
    baseFilters?: ProbuildQuery
    emptyMessage: string
    showChampionFilter?: boolean
    useVirtualList?: boolean
    filterVariant?: 'inline' | 'card'
    /** Keeps the chosen filters in the address, for the page where the feed is the whole page. */
    filtersInUrl?: boolean
    /** Takes over patch changes (a patch landing page moves to another page); null is the latest patch. */
    onPatchChange?: (patch: string | null) => void
}

export function ProbuildsFeed({
    baseFilters = {},
    emptyMessage,
    showChampionFilter = true,
    useVirtualList = false,
    filterVariant = 'inline',
    filtersInUrl = false,
    onPatchChange,
}: ProbuildsFeedProps) {
    const [searchParams, setSearchParams] = useSearchParams()
    const [localFilters, setLocalFilters] = useState<ProbuildQuery>({})
    // The page's own filters (a landing page's patch) win over the address.
    const filters: ProbuildQuery = { ...(filtersInUrl ? filtersFromAddress(searchParams, baseFilters) : localFilters), ...baseFilters }
    const { data: runes } = useRunes()

    const { data: patches, isPending: isPatchesPending } = useQuery(probuildQueries.patches())

    const patch = filters.patch ?? patches?.[0]
    const currentRegion = REGION_CODES.find((code) => code === filters.region) ?? null
    const currentRole = ROLES.find((role) => role === filters.role) ?? null

    const { data: champData } = useChampions({ enabled: showChampionFilter })

    const champions = useMemo(
        () => [...Object.values(champData ?? {})].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
        [champData],
    )

    const handleFilterChange = useCallback(
        (key: ProbuildFilterKey, value: string | string[] | null) => {
            let chosen = typeof value === 'string' && value !== '' ? value : null
            // The latest patch is the default, so picking it clears the filter instead of pinning it.
            if (key === 'patch' && chosen === patches?.[0]) chosen = null
            if (key === 'patch' && onPatchChange) return onPatchChange(chosen)
            if (filtersInUrl) {
                setSearchParams((current) => {
                    const next = new URLSearchParams(current)
                    if (chosen) next.set(key, chosen)
                    else next.delete(key)
                    return next
                })
                return
            }
            setLocalFilters((prev) => {
                const next = { ...prev }
                if (chosen) next[key] = chosen
                else delete next[key]
                return next
            })
        },
        [filtersInUrl, onPatchChange, patches, setSearchParams],
    )

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, isPending, isError, refetch } = useInfiniteQuery({
        ...probuildQueries.list({ ...filters, patch }),
        enabled: patch !== undefined || !isPatchesPending,
    })

    // Rows arrive ordered by kickoff, because that is the indexed column — ordering by end
    // time in SQL measured 1.9s against 7.7ms. But the age shown on each row is measured
    // from the final whistle, and games run 6 to 25 minutes, so kickoff order reads as
    // shuffled ("10m ago" above "3m ago"). Sorting the loaded rows by end time here makes
    // the list agree with its own labels.
    const items = useMemo(
        () =>
            (data?.pages.flatMap((page) => page.data) ?? [])
                .slice()
                .sort(
                    (a, b) =>
                        matchEndedAt(b.gameStartTime, b.gameDurationMinutes, b.gameDurationSeconds).getTime() -
                        matchEndedAt(a.gameStartTime, a.gameDurationMinutes, a.gameDurationSeconds).getTime(),
                ),
        [data],
    )

    // Only the first page reports freshness; later pages walk backwards in time.
    const freshness = data?.pages[0]?.meta.freshness ?? null

    const filterContent = (
        <div className="w-full flex flex-col gap-2.5">
            <div className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark">
                <ToggleButton
                    isSelected={!filters.region}
                    onChange={() => handleFilterChange('region', null)}
                    className={REGION_BUTTON_CLASS}
                >
                    <Icon type="leagues" className="h-5 w-5" />
                    ALL
                </ToggleButton>
                <ToggleButtonGroup
                    aria-label="Regions"
                    selectionMode="multiple"
                    selectedKeys={filters.region ? [filters.region] : []}
                    onSelectionChange={(keys) => handleFilterChange('region', exclusiveSelection(keys, REGION_CODES, currentRegion))}
                    className="contents"
                >
                    {SUMMONER_REGIONS.map((region) => (
                        <ToggleButton key={region.code} id={region.code} className={REGION_BUTTON_CLASS}>
                            <RegionIcon region={region.code} alt="" className="h-5 w-5" />
                            {region.code}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5">
                <AsyncSelect
                    {...playerOptions}
                    placeholder="Select Player"
                    value={filters.playerSlug ?? null}
                    onChange={(value) => handleFilterChange('playerSlug', value)}
                    startIcon={<Icon type="search" className="w-[18px] h-[18px]" />}
                    className="w-full lg:flex-[1_1_32%]"
                />

                {showChampionFilter && (
                    <AsyncSelect
                        queryKey={['options', 'champions']}
                        placeholder="All Champions"
                        value={filters.championId ?? null}
                        onChange={(value) => handleFilterChange('championId', value)}
                        startIcon={<Icon type="champions" className="w-[18px] h-[18px]" />}
                        className="w-full lg:flex-[1_1_32%]"
                        loadOptions={({ search }) => {
                            const q = search.trim().toLowerCase()
                            return champions
                                .filter((champion) => !q || champion.name.toLowerCase().includes(q))
                                .map((champion) => ({
                                    value: champion.key,
                                    label: champion.name,
                                    imageUrl: dd.images.champion(champion.image.full),
                                }))
                        }}
                    />
                )}

                <RoleToggleGroup value={currentRole} onChange={(role) => handleFilterChange('role', role)} />

                <AsyncSelect
                    queryKey={['options', 'probuild-patches', patches]}
                    placeholder="Patch"
                    value={patch ?? null}
                    onChange={(value) => handleFilterChange('patch', value)}
                    startIcon={<Icon type="patch" className="w-[18px] h-[18px]" />}
                    className="w-full lg:flex-[1_1_32%]"
                    loadOptions={({ search }) => {
                        const q = search.trim().toLowerCase()
                        return (patches ?? [])
                            .filter((patch) => !q || patch.toLowerCase().includes(q))
                            .map((patch) => ({ value: patch, label: patch }))
                    }}
                />

                <OptionSelect
                    label="Rank"
                    placeholder="Select rank"
                    options={RANK_OPTIONS}
                    value={RANK_OPTIONS.find((rank) => rank.value === filters.rank)?.value ?? ''}
                    onChange={(next) => handleFilterChange('rank', next || null)}
                    startIcon={<Icon type="rank" className="w-[18px] h-[18px]" />}
                    className="w-full lg:flex-[1_1_32%]"
                />

                <OptionSelect
                    label="Region"
                    placeholder="All Regions"
                    options={REGION_OPTIONS}
                    value={filters.region ?? ''}
                    onChange={(next) => handleFilterChange('region', next || null)}
                    className="lg:hidden"
                />
            </div>
        </div>
    )

    return (
        <div className="flex flex-col gap-4">
            {filterVariant === 'card' ? (
                <div className="flex flex-col items-start rounded-2xl bg-pb-graymid border border-white/5 overflow-hidden">
                    <div className="w-full flex flex-wrap p-3 lg:p-4 items-center gap-2.5">{filterContent}</div>
                </div>
            ) : (
                filterContent
            )}

            <DataFreshness freshness={freshness} />

            {isError && items.length === 0 ? (
                <ErrorMessage message="Failed to load builds." onRetry={() => void refetch()} />
            ) : isPending && items.length === 0 ? (
                <div className="flex justify-center py-10">
                    <Spinner color="current" className="size-5 text-brand-500" />
                </div>
            ) : items.length === 0 ? (
                <EmptyState message={emptyMessage} icon="probuilds" />
            ) : useVirtualList ? (
                <VirtualList
                    items={items}
                    estimateSize={72}
                    renderItem={(build) => (
                        <div className="pb-2.5">
                            <ProbuildRow build={build} runes={runes ?? []} />
                        </div>
                    )}
                />
            ) : (
                <div className="flex flex-col gap-2.5">
                    {items.map((build) => (
                        <ProbuildRow key={`${build.matchId}-${build.matchInfoId}`} build={build} runes={runes ?? []} />
                    ))}
                </div>
            )}

            <LoadMore
                hasMore={hasNextPage}
                loading={isFetchingNextPage}
                failed={isFetchNextPageError}
                onClick={() => void fetchNextPage()}
            />
        </div>
    )
}
