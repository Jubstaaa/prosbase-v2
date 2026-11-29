import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { useNavigate } from 'react-router'

import {
    AsyncSelect,
    type AsyncSelectOption,
} from '@/components/filters/async-select.tsx'
import { exclusiveSelection } from '@/components/filters/toggle-selection.ts'
import { WomenLeagueToggle } from '@/components/filters/women-league-toggle.tsx'
import { Icon } from '@/components/icons/icon.tsx'
import { RoleIcon } from '@/components/icons/role-icon.tsx'
import { RegionIcon } from '@/components/lol/region-icon.tsx'
import { Flag } from '@/components/ui/flag.tsx'
import { api, type CountryList, type TeamListPage } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/images.ts'
import { playerOptions } from '@/lib/lol/player-options.ts'

import type { LeaderboardFilterState } from './use-leaderboard-filters.ts'

const TEAM_FILTERS = ['true', 'false'] as const

const regionButtonClass =
    'flex h-auto min-w-0 shrink-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-500 data-[selected=true]:bg-transparent data-[selected=true]:text-brand-500'
const segmentClass =
    'h-10 min-w-0 rounded-none bg-pb-graydark px-4 text-sm font-semibold whitespace-nowrap text-white/65 transition-all data-[hovered=true]:bg-pb-grayhover data-[selected=true]:bg-brand-700 data-[selected=true]:text-white'

export function LeaderboardFilters({
    state,
}: {
    state: LeaderboardFilterState
}) {
    const navigate = useNavigate()

    return (
        <div className="flex w-full flex-wrap items-start gap-3">
            <div className="w-full flex px-1 py-1 gap-1 items-center rounded-xl bg-pb-graydark overflow-x-auto lg:gap-0 lg:justify-between lg:overflow-visible">
                <ToggleButton
                    className={regionButtonClass}
                    isSelected={state.regions.length === 0}
                    onChange={state.clearRegions}>
                    <Icon className="h-5 w-5" type="leagues" />
                    ALL
                </ToggleButton>
                <ToggleButtonGroup
                    aria-label="Regions"
                    className="contents"
                    onSelectionChange={keys => {
                        const changed = SUMMONER_REGIONS.find(
                            region =>
                                keys.has(region.code) !==
                                state.regions.includes(region.code)
                        )
                        if (changed) state.toggleRegion(changed.code)
                    }}
                    selectedKeys={state.regions}
                    selectionMode="multiple">
                    {SUMMONER_REGIONS.map(region => (
                        <ToggleButton
                            className={regionButtonClass}
                            id={region.code}
                            key={region.code}>
                            <RegionIcon
                                alt=""
                                className="h-5 w-5"
                                region={region.code}
                            />
                            {region.code}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5">
                <ToggleButtonGroup
                    aria-label="Roles"
                    className="flex overflow-hidden rounded-xl border border-white/5"
                    onSelectionChange={keys => {
                        const changed = ROLES.find(
                            role =>
                                keys.has(role) !== state.roles.includes(role)
                        )
                        if (changed) state.toggleRole(changed)
                    }}
                    selectedKeys={state.roles}
                    selectionMode="multiple">
                    {ROLES.map(role => (
                        <ToggleButton
                            aria-label={role}
                            className="flex h-10 w-10 min-w-0 items-center justify-center rounded-none bg-pb-graydark opacity-60 transition-all data-[hovered=true]:bg-pb-grayhover data-[selected=true]:bg-brand-500 data-[selected=true]:opacity-100"
                            id={role}
                            isIconOnly
                            key={role}>
                            <RoleIcon className="h-4 w-4" role={role} />
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>

                <ToggleButtonGroup
                    aria-label="Team"
                    className="flex overflow-hidden rounded-xl border border-white/5"
                    onSelectionChange={keys => {
                        state.setHasTeam(
                            exclusiveSelection(
                                keys,
                                TEAM_FILTERS,
                                state.hasTeam
                            )
                        )
                    }}
                    selectedKeys={state.hasTeam ? [state.hasTeam] : []}
                    selectionMode="multiple">
                    <ToggleButton className={segmentClass} id="true">
                        Team
                    </ToggleButton>
                    <ToggleButton className={segmentClass} id="false">
                        No Team
                    </ToggleButton>
                </ToggleButtonGroup>

                <WomenLeagueToggle
                    active={state.women}
                    onClick={state.toggleWomen}
                />

                <AsyncSelect
                    {...playerOptions}
                    className="flex-1 min-w-0 basis-full sm:basis-0"
                    onChange={value => {
                        if (value && !Array.isArray(value))
                            void navigate(`/player/${value}`)
                    }}
                    placeholder="Select player"
                    startIcon={
                        <Icon className="w-[18px] h-[18px]" type="pros" />
                    }
                    value={null}
                />
            </div>

            <AsyncSelect
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={loadCountries}
                multiple
                onChange={value => {
                    state.setCountries(asList(value))
                }}
                placeholder="Select country"
                queryKey={['options', 'leaderboard-countries']}
                renderOption={(option, selected) => (
                    <>
                        <Flag
                            className="!w-6 !h-4 rounded object-cover"
                            code={option.value}
                        />
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">
                                {option.label}
                            </div>
                            <div className="truncate text-xs text-white/50">
                                {option.value}
                            </div>
                        </div>
                        {selected && (
                            <span aria-hidden="true" className="text-brand-400">
                                ✓
                            </span>
                        )}
                    </>
                )}
                startIcon={<Icon className="w-[18px] h-[18px]" type="world" />}
                value={state.countries}
            />

            <AsyncSelect
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={loadLeagues}
                multiple
                onChange={value => {
                    state.setLeagues(asList(value))
                }}
                placeholder="Select league"
                queryKey={['options', 'leaderboard-leagues']}
                startIcon={
                    <Icon className="w-[18px] h-[18px]" type="leagues" />
                }
                value={state.leagues}
            />

            <AsyncSelect
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={loadTeams}
                multiple
                onChange={value => {
                    state.setTeams(asList(value))
                }}
                placeholder="Select team"
                queryKey={['options', 'leaderboard-teams']}
                startIcon={<Icon className="w-[18px] h-[18px]" type="teams" />}
                value={state.teams}
            />
        </div>
    )
}

function asList(value: null | string | string[]) {
    if (Array.isArray(value)) return value
    return value ? [value] : []
}

function countryOption(country: {
    code: string
    name: string
}): AsyncSelectOption {
    return {
        imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
        label: country.name,
        value: country.code,
    }
}

async function loadCountries({
    limit,
    page,
    search,
}: {
    limit: number
    page: number
    search: string
}) {
    const result: CountryList = await api.countries({ limit, page, search })
    return { ...result, data: result.data.map(countryOption) }
}

async function loadLeagues({
    limit,
    page,
    search,
}: {
    limit: number
    page: number
    search: string
}) {
    const result = await api.leagues({ limit, page, search })
    return {
        ...result,
        data: result.data.map(league => ({
            label: league.shortName || league.name,
            subtitle: league.name,
            value: String(league.id),
        })),
    }
}

async function loadTeams({
    limit,
    page,
    search,
}: {
    limit: number
    page: number
    search: string
}) {
    const result: TeamListPage = await api.teams({ limit, page, search })
    return {
        ...result,
        data: result.data.map(team => ({
            imageUrl: getTeamLogo(team.logo),
            label: team.name,
            subtitle: team.leagues[0]?.name ?? null,
            value: String(team.id),
        })),
    }
}
