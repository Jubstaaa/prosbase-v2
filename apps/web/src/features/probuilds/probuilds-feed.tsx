import { useCallback, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { SUMMONER_REGIONS } from '@prosbase/types'
import { api } from '@/lib/api.ts'
import { dd, fetchChampions } from '@/lib/ddragon.ts'
import { cn, getPlayerImage, matchEndedAt } from '@/lib/utils.ts'
import { AsyncSelect } from '@/components/async-select.tsx'
import { DataFreshness } from '@/components/data-freshness.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { ProbuildRow, useRunes } from '@/features/probuilds/probuild-row.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import type { ProbuildQuery } from '@prosbase/types'

type ProbuildFilterKey = Exclude<keyof ProbuildQuery, 'cursor' | 'limit'>

const ROLES = ['top', 'jungle', 'mid', 'bot', 'support']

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
]

interface ProbuildsFeedProps {
    baseFilters?: ProbuildQuery
    queryKey: string
    emptyMessage: string
    showChampionFilter?: boolean
    useVirtualList?: boolean
    filterVariant?: 'inline' | 'card'
}

export function ProbuildsFeed({
    baseFilters = {},
    queryKey,
    emptyMessage,
    showChampionFilter = true,
    useVirtualList = false,
    filterVariant = 'inline',
}: ProbuildsFeedProps) {
    const [filters, setFilters] = useState<ProbuildQuery>(baseFilters)
    const { data: runes } = useRunes()

    const { data: patches, isPending: isPatchesPending } = useQuery({
        queryKey: ['probuild-patches'],
        queryFn: api.probuildPatches,
        staleTime: 1000 * 60 * 60,
    })

    const patch = filters.patch ?? patches?.[0]

    const { data: champData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
        enabled: showChampionFilter,
    })

    const champions = useMemo(
        () => [...Object.values(champData ?? {})].sort((a: any, b: any) => (a.name ?? '').localeCompare(b.name ?? '')),
        [champData],
    )

    const handleFilterChange = useCallback(
        (key: ProbuildFilterKey, value: string | string[] | null) => {
            setFilters((prev) => {
                const next = { ...baseFilters, ...prev }
                if (typeof value !== 'string' || value === '') delete next[key]
                else next[key] = value
                return next
            })
        },
        [baseFilters],
    )

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isPending } = useInfiniteQuery({
        queryKey: [queryKey, filters, patch],
        queryFn: ({ pageParam }) =>
            api.probuilds({
                ...filters,
                patch,
                cursor: pageParam,
                limit: 20,
            }),
        enabled: patch !== undefined || !isPatchesPending,
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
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
                <button
                    onClick={() => handleFilterChange('region', null)}
                    className={cn(
                        'flex flex-col items-center gap-1 text-3xs font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                        !filters.region && 'text-brand-500 !opacity-100',
                    )}
                >
                    <Icon type="leagues" className="h-5 w-5" />
                    ALL
                </button>
                {[...SUMMONER_REGIONS].map((region) => (
                    <button
                        key={region.code}
                        onClick={() => handleFilterChange('region', filters.region === region.code ? null : region.code)}
                        className={cn(
                            'flex flex-col items-center gap-1 text-3xs font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                            filters.region === region.code && 'text-brand-500 !opacity-100',
                        )}
                    >
                        <RegionIcon region={region.code} alt="" className="h-5 w-5" />
                        {region.code}
                    </button>
                ))}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5">
                <AsyncSelect
                    queryKey={`${queryKey}-player-filter`}
                    placeholder="Select Player"
                    value={filters.playerSlug ?? null}
                    onChange={(value) => handleFilterChange('playerSlug', value)}
                    startIcon={<Icon type="search" className="w-[18px] h-[18px]" />}
                    className="w-full lg:flex-[1_1_32%]"
                    loadOptions={async ({ search, limit }) => {
                        const result = await api.players({ search, limit })
                        return result.data.map((player) => ({
                            value: player.slug,
                            label: player.rosterName ?? '',
                            imageUrl: getPlayerImage(player.photo),
                        }))
                    }}
                />

                {showChampionFilter && (
                    <AsyncSelect
                        queryKey={`${queryKey}-champion-filter`}
                        placeholder="All Champions"
                        value={filters.championId ?? null}
                        onChange={(value) => handleFilterChange('championId', value)}
                        startIcon={<Icon type="champions" className="w-[18px] h-[18px]" />}
                        className="w-full lg:flex-[1_1_32%]"
                        loadOptions={async ({ search }) => {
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

                <div className="flex rounded-xl overflow-hidden border border-white/5">
                    {ROLES.map((role) => (
                        <button
                            key={role}
                            onClick={() => handleFilterChange('role', filters.role === role ? null : role)}
                            aria-label={role}
                            aria-pressed={filters.role === role}
                            className={cn(
                                'w-10 h-10 flex items-center justify-center opacity-60 transition-all',
                                filters.role === role ? 'bg-brand-500 opacity-100' : 'bg-pb-graydark hover:bg-pb-grayhover',
                            )}
                        >
                            <RoleIcon role={role} className="h-4 w-4" />
                        </button>
                    ))}
                </div>

                <AsyncSelect
                    queryKey={`${queryKey}-patch-filter`}
                    placeholder="Patch"
                    value={patch ?? null}
                    onChange={(value) => handleFilterChange('patch', value)}
                    startIcon={<Icon type="patch" className="w-[18px] h-[18px]" />}
                    className="w-full lg:flex-[1_1_32%]"
                    loadOptions={async ({ search }) => {
                        const q = search.trim().toLowerCase()
                        return (patches ?? [])
                            .filter((patch) => !q || patch.toLowerCase().includes(q))
                            .map((patch) => ({ value: patch, label: patch }))
                    }}
                />

                <AsyncSelect
                    queryKey={`${queryKey}-rank-filter`}
                    placeholder="Select rank"
                    value={filters.rank ?? null}
                    onChange={(value) => handleFilterChange('rank', value)}
                    startIcon={<Icon type="rank" className="w-[18px] h-[18px]" />}
                    className="w-full lg:flex-[1_1_32%]"
                    loadOptions={async ({ search }) => {
                        const q = search.trim().toLowerCase()
                        return RANKS.filter((rank) => !q || rank.label.toLowerCase().includes(q))
                    }}
                />

                <select
                    aria-label="Region"
                    value={filters.region ?? ''}
                    onChange={(e) => handleFilterChange('region', e.target.value)}
                    className="lg:hidden w-full bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer"
                >
                    <option value="">All Regions</option>
                    {[...SUMMONER_REGIONS].map((region) => (
                        <option key={region.code} value={region.code}>
                            {region.name}
                        </option>
                    ))}
                </select>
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

            {isPending && items.length === 0 ? (
                <div className="flex justify-center py-10">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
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

            <LoadMore hasMore={hasNextPage} loading={isFetchingNextPage} onClick={() => fetchNextPage()} />
        </div>
    )
}
