import { useNavigate } from 'react-router'
import { ToggleButton, ToggleButtonGroup } from '@heroui/react'
import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared'
import { api, type CountryList, type TeamListPage } from '@/lib/api.ts'
import { getTeamLogo } from '@/lib/images.ts'
import { playerOptions } from '@/lib/player-options.ts'
import { AsyncSelect, type AsyncSelectOption } from '@/components/async-select.tsx'
import { Flag } from '@/components/flag.tsx'
import { Icon } from '@/components/icons.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { WomenLeagueToggle } from '@/components/women-league-toggle.tsx'
import type { LeaderboardFilterState } from './use-leaderboard-filters.ts'

const regionButtonClass =
    'flex h-auto min-w-0 shrink-0 flex-col items-center gap-1 bg-transparent px-2 py-1 text-3xs font-bold text-white/50 transition-all data-[hovered=true]:bg-transparent data-[hovered=true]:text-brand-500 data-[selected=true]:bg-transparent data-[selected=true]:text-brand-500'
const segmentClass =
    'h-10 min-w-0 rounded-none bg-pb-graydark px-4 text-sm font-semibold whitespace-nowrap text-white/65 transition-all data-[hovered=true]:bg-pb-grayhover data-[selected=true]:bg-brand-700 data-[selected=true]:text-white'

function asList(value: string | string[] | null) {
    if (Array.isArray(value)) return value
    return value ? [value] : []
}

function countryOption(country: { code: string; name: string }): AsyncSelectOption {
    return { value: country.code, label: country.name, imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png` }
}

async function loadCountries({ search, page, limit }: { search: string; page: number; limit: number }) {
    const result: CountryList = await api.countries({ search, page, limit })
    return { ...result, data: result.data.map(countryOption) }
}

async function loadLeagues({ search, page, limit }: { search: string; page: number; limit: number }) {
    const result = await api.leagues({ search, page, limit })
    return {
        ...result,
        data: result.data.map((league) => ({ value: String(league.id), label: league.shortName || league.name, subtitle: league.name })),
    }
}

async function loadTeams({ search, page, limit }: { search: string; page: number; limit: number }) {
    const result: TeamListPage = await api.teams({ search, page, limit })
    return {
        ...result,
        data: result.data.map((team) => ({
            value: String(team.id),
            label: team.name,
            subtitle: team.leagues?.[0]?.name ?? null,
            imageUrl: getTeamLogo(team.logo),
        })),
    }
}

export function LeaderboardFilters({ state }: { state: LeaderboardFilterState }) {
    const navigate = useNavigate()

    return (
        <div className="flex w-full flex-wrap items-start gap-3">
            {/* Scrolls horizontally on phones instead of hiding region filtering there. */}
            <div className="w-full flex px-1 py-1 gap-1 items-center rounded-xl bg-pb-graydark overflow-x-auto lg:gap-0 lg:justify-between lg:overflow-visible">
                <ToggleButton isSelected={state.regions.length === 0} onChange={state.clearRegions} className={regionButtonClass}>
                    <Icon type="leagues" className="h-5 w-5" />
                    ALL
                </ToggleButton>
                <ToggleButtonGroup
                    aria-label="Regions"
                    selectionMode="multiple"
                    selectedKeys={state.regions}
                    onSelectionChange={(keys) => {
                        const changed = SUMMONER_REGIONS.find((region) => keys.has(region.code) !== state.regions.includes(region.code))
                        if (changed) state.toggleRegion(changed.code)
                    }}
                    className="contents"
                >
                    {SUMMONER_REGIONS.map((region) => (
                        <ToggleButton key={region.code} id={region.code} className={regionButtonClass}>
                            <RegionIcon region={region.code} alt="" className="h-5 w-5" />
                            {region.code}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5">
                <ToggleButtonGroup
                    aria-label="Roles"
                    selectionMode="multiple"
                    selectedKeys={state.roles}
                    onSelectionChange={(keys) => {
                        const changed = ROLES.find((role) => keys.has(role) !== state.roles.includes(role))
                        if (changed) state.toggleRole(changed)
                    }}
                    className="flex overflow-hidden rounded-xl border border-white/5"
                >
                    {ROLES.map((role) => (
                        <ToggleButton
                            key={role}
                            id={role}
                            aria-label={role}
                            isIconOnly
                            className="flex h-10 w-10 min-w-0 items-center justify-center rounded-none bg-pb-graydark opacity-60 transition-all data-[hovered=true]:bg-pb-grayhover data-[selected=true]:bg-brand-500 data-[selected=true]:opacity-100"
                        >
                            <RoleIcon role={role} className="h-4 w-4" />
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>

                {/* Two exclusive toggles kept as pressed buttons: picking one drops the other. */}
                <ToggleButtonGroup
                    aria-label="Team"
                    selectionMode="multiple"
                    selectedKeys={state.hasTeam ? [state.hasTeam] : []}
                    onSelectionChange={(keys) => {
                        const added = (['true', 'false'] as const).find((key) => keys.has(key) && key !== state.hasTeam)
                        state.setHasTeam(added ?? null)
                    }}
                    className="flex overflow-hidden rounded-xl border border-white/5"
                >
                    <ToggleButton id="true" className={segmentClass}>
                        Team
                    </ToggleButton>
                    <ToggleButton id="false" className={segmentClass}>
                        No Team
                    </ToggleButton>
                </ToggleButtonGroup>

                <WomenLeagueToggle active={state.women} onClick={state.toggleWomen} />

                <AsyncSelect
                    {...playerOptions}
                    placeholder="Select player"
                    value={null}
                    onChange={(value) => {
                        if (value && !Array.isArray(value)) void navigate(`/player/${value}`)
                    }}
                    startIcon={<Icon type="pros" className="w-[18px] h-[18px]" />}
                    className="flex-1 min-w-0 basis-full sm:basis-0"
                />
            </div>

            <AsyncSelect
                queryKey={['options', 'leaderboard-countries']}
                placeholder="Select country"
                value={state.countries}
                onChange={(value) => state.setCountries(asList(value))}
                multiple
                startIcon={<Icon type="world" className="w-[18px] h-[18px]" />}
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={loadCountries}
                renderOption={(option, selected) => (
                    <>
                        <Flag code={option.value} className="!w-6 !h-4 rounded object-cover" />
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold">{option.label}</div>
                            <div className="truncate text-xs text-white/50">{option.value}</div>
                        </div>
                        {selected && (
                            <span className="text-brand-400" aria-hidden="true">
                                ✓
                            </span>
                        )}
                    </>
                )}
            />

            <AsyncSelect
                queryKey={['options', 'leaderboard-leagues']}
                placeholder="Select league"
                value={state.leagues}
                onChange={(value) => state.setLeagues(asList(value))}
                multiple
                startIcon={<Icon type="leagues" className="w-[18px] h-[18px]" />}
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={loadLeagues}
            />

            <AsyncSelect
                queryKey={['options', 'leaderboard-teams']}
                placeholder="Select team"
                value={state.teams}
                onChange={(value) => state.setTeams(asList(value))}
                multiple
                startIcon={<Icon type="teams" className="w-[18px] h-[18px]" />}
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={loadTeams}
            />
        </div>
    )
}
