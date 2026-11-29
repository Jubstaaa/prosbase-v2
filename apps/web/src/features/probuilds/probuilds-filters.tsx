import type { ProbuildQuery } from '@prosbase/shared/player'

import type { useChampions } from '@/lib/lol/use-ddragon.ts'

import { AsyncSelect } from '@/components/filters/async-select.tsx'
import { OptionSelect } from '@/components/filters/option-select.tsx'
import { RegionToggleGroup } from '@/components/filters/region-toggle-group.tsx'
import { RoleToggleGroup } from '@/components/filters/role-toggle-group.tsx'
import { Icon } from '@/components/icons/icon.tsx'
import { dd } from '@/lib/lol/ddragon.ts'
import { playerOptions } from '@/lib/lol/player-options.ts'

import {
    type ProbuildFilterKey,
    RANK_OPTIONS,
    REGION_OPTIONS,
} from './probuilds-feed.utils.ts'

type Champion = NonNullable<ReturnType<typeof useChampions>['data']>[string]

interface ProbuildsFiltersProps {
    champions: Champion[]
    currentRole: Parameters<typeof RoleToggleGroup>[0]['value']
    filters: ProbuildQuery
    lockedPlayer: boolean
    onChange: (key: ProbuildFilterKey, value: null | string | string[]) => void
    patch: string | undefined
    patches: string[] | undefined
    showChampionFilter: boolean
}

export function ProbuildsFilters({
    champions,
    currentRole,
    filters,
    lockedPlayer,
    onChange: handleFilterChange,
    patch,
    patches,
    showChampionFilter,
}: ProbuildsFiltersProps) {
    return (
        <div className="w-full flex flex-col gap-2.5">
            <RegionToggleGroup
                onChange={region => {
                    handleFilterChange('region', region)
                }}
                value={filters.region ?? null}
            />

            <div className="flex w-full flex-wrap items-center gap-2.5">
                {!lockedPlayer && (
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
}
