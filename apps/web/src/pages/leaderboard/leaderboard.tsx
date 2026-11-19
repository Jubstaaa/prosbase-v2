import { useState, useMemo, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useInfiniteQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { cn, getTeamLogo, getPlayerImage } from '@/lib/utils.ts'
import { RoleIcon } from '@/components/role-icon.tsx'
import { RegionIcon } from '@/components/region-icon.tsx'
import { Icon } from '@/components/icons.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { Flag } from '@/components/flag.tsx'
import { LeaderboardRow } from '@/components/leaderboard-row-cells.tsx'
import { SUMMONER_REGIONS } from '@prosbase/types'
import { AsyncSelect } from '@/components/async-select.tsx'
import { LoadMore } from '@/components/load-more.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'
import { WomenLeagueToggle } from '@/components/women-league-toggle.tsx'
import type { LeaderboardQuery } from '@prosbase/types'

const ROLES = ['top', 'jungle', 'mid', 'bot', 'support']

export function LeaderboardPage() {
    // /leaderboards/:region is an indexable landing page for exactly one region, so there
    // the URL owns the region filter; /leaderboards keeps its free-form multi-select.
    const { region: regionParam } = useParams()
    const landingRegion = regionParam ? regionParam.toUpperCase() : null
    const landingRegionName = SUMMONER_REGIONS.find((entry) => entry.code === landingRegion)?.name ?? null
    const [selectedRegions, setSelectedRegions] = useState<string[]>(landingRegion ? [landingRegion] : [])
    const [selectedRoles, setSelectedRoles] = useState<string[]>([])
    const [selectedCountries, setSelectedCountries] = useState<string[]>([])
    const [selectedLeagueIds, setSelectedLeagueIds] = useState<string[]>([])
    const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([])
    const [hasTeam, setHasTeam] = useState<string | null>(null)
    const [womenOnly, setWomenOnly] = useState(false)
    const navigate = useNavigate()

    const handleRegionToggle = useCallback(
        (code: string) => {
            if (landingRegion) {
                void navigate(code.toUpperCase() === landingRegion ? '/leaderboards' : `/leaderboards/${code.toLowerCase()}`)
                return
            }

            setSelectedRegions((prev) => (prev.includes(code) ? prev.filter((r) => r !== code) : [...prev, code]))
        },
        [landingRegion, navigate],
    )

    // React Router reuses this component across /leaderboards/:region changes, so the
    // initial state alone would go stale when navigating region to region.
    const [appliedLandingRegion, setAppliedLandingRegion] = useState(landingRegion)
    if (appliedLandingRegion !== landingRegion) {
        setAppliedLandingRegion(landingRegion)
        setSelectedRegions(landingRegion ? [landingRegion] : [])
    }

    const handleRoleToggle = useCallback((role: string) => {
        setSelectedRoles((prev) => (prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role]))
    }, [])

    const filters = useMemo(() => {
        const f: LeaderboardQuery = {}
        if (selectedRegions.length > 0) f.region = selectedRegions
        if (selectedRoles.length > 0) f.role = selectedRoles
        if (selectedCountries.length > 0) f.country = selectedCountries
        if (selectedLeagueIds.length > 0) f.league = selectedLeagueIds
        if (selectedTeamIds.length > 0) f.team = selectedTeamIds
        if (hasTeam) f.hasTeam = hasTeam
        if (womenOnly) f.women = true
        return f
    }, [selectedRegions, selectedRoles, selectedCountries, selectedLeagueIds, selectedTeamIds, hasTeam, womenOnly])

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError } = useInfiniteQuery({
        queryKey: ['leaderboard', filters],
        queryFn: ({ pageParam }) =>
            api.leaderboard({
                ...filters,
                page: pageParam.page,
                version: pageParam.version,
                limit: 50,
            }),
        initialPageParam: { page: 1, version: undefined } as { page: number; version?: string },
        getNextPageParam: ({ meta }) => (meta.hasNextPage ? { page: meta.page + 1, version: meta.version } : undefined),
    })

    const items = useMemo(() => data?.pages.flatMap((page) => page.data) ?? [], [data])

    // The API answers 404 for a region that does not exist, so the page agrees.
    if (landingRegion && !SUMMONER_REGIONS.some((entry) => entry.code === landingRegion)) return <NotFoundPage />
    if (isError) return <ErrorMessage />

    const filterBar = (
        <div className="flex w-full flex-wrap items-start gap-3">
            {/* Was hidden below lg, which removed region filtering entirely on phones.
                Now scrolls horizontally instead of disappearing. */}
            <div className="w-full flex px-1 py-1 gap-1 items-center rounded-xl bg-pb-graydark overflow-x-auto lg:gap-0 lg:justify-between lg:overflow-visible">
                <button
                    onClick={() => (landingRegion ? navigate('/leaderboards') : setSelectedRegions([]))}
                    className={cn(
                        'flex shrink-0 flex-col items-center gap-1 text-[10px] font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                        selectedRegions.length === 0 && 'text-brand-500 !opacity-100',
                    )}
                >
                    <Icon type="leagues" className="h-5 w-5" />
                    ALL
                </button>
                {SUMMONER_REGIONS.map((r: any) => (
                    <button
                        key={r.code}
                        onClick={() => handleRegionToggle(r.code)}
                        className={cn(
                            'flex shrink-0 flex-col items-center gap-1 text-[10px] font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                            selectedRegions.includes(r.code) && 'text-brand-500 !opacity-100',
                        )}
                    >
                        <RegionIcon region={r.code} alt="" className="h-5 w-5" />
                        {r.code}
                    </button>
                ))}
            </div>

            <div className="flex w-full flex-wrap items-center gap-2.5">
                <div className="flex rounded-xl overflow-hidden border border-white/5">
                    {ROLES.map((role) => (
                        <button
                            key={role}
                            onClick={() => handleRoleToggle(role)}
                            aria-label={role}
                            aria-pressed={selectedRoles.includes(role)}
                            className={cn(
                                'w-10 h-10 flex items-center justify-center opacity-60 transition-all',
                                selectedRoles.includes(role) ? 'bg-brand-500 opacity-100' : 'bg-pb-graydark hover:bg-pb-grayhover',
                            )}
                        >
                            <RoleIcon role={role} className="h-4 w-4" />
                        </button>
                    ))}
                </div>

                <div className="flex rounded-xl overflow-hidden border border-white/5">
                    <button
                        onClick={() => setHasTeam(hasTeam === 'true' ? null : 'true')}
                        className={cn(
                            'px-4 h-10 text-sm font-semibold whitespace-nowrap transition-all',
                            hasTeam === 'true' ? 'bg-brand-700 text-white' : 'bg-pb-graydark text-white/65 hover:bg-pb-grayhover',
                        )}
                    >
                        Team
                    </button>
                    <button
                        onClick={() => setHasTeam(hasTeam === 'false' ? null : 'false')}
                        className={cn(
                            'px-4 h-10 text-sm font-semibold whitespace-nowrap transition-all',
                            hasTeam === 'false' ? 'bg-brand-700 text-white' : 'bg-pb-graydark text-white/65 hover:bg-pb-grayhover',
                        )}
                    >
                        No Team
                    </button>
                </div>

                <WomenLeagueToggle active={womenOnly} onClick={() => setWomenOnly((prev) => !prev)} />

                <AsyncSelect
                    queryKey="leaderboard-players"
                    placeholder="Select player"
                    value={null}
                    onChange={(value) => {
                        if (value && !Array.isArray(value)) void navigate(`/player/${value}`)
                    }}
                    startIcon={<Icon type="pros" className="w-[18px] h-[18px]" />}
                    className="flex-1 min-w-0 basis-full sm:basis-0"
                    loadOptions={async ({ search, limit }) => {
                        const result = await api.players({ search, limit })
                        return {
                            data: result.data.map((player) => ({
                                value: player.slug,
                                label: player.rosterName ?? '',
                                subtitle: player.team?.name ?? null,
                                imageUrl: getPlayerImage(player.photo),
                            })),
                            meta: { hasNextPage: false },
                        }
                    }}
                />
            </div>

            <AsyncSelect
                queryKey="leaderboard-countries"
                placeholder="Select country"
                value={selectedCountries}
                onChange={(value) => setSelectedCountries(Array.isArray(value) ? value : value ? [value] : [])}
                multiple
                startIcon={<Icon type="world" className="w-[18px] h-[18px]" />}
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={async ({ search, page, limit }) => {
                    const result = await api.countries({ search, page, limit })
                    return result.data
                        ? {
                              ...result,
                              data: result.data.map((country: any) => ({
                                  value: country.code,
                                  label: country.name,
                                  imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
                              })),
                          }
                        : (result as any[]).map((country: any) => ({
                              value: country.code,
                              label: country.name,
                              imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
                          }))
                }}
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
                queryKey="leaderboard-leagues"
                placeholder="Select league"
                value={selectedLeagueIds}
                onChange={(value) => setSelectedLeagueIds(Array.isArray(value) ? value : value ? [value] : [])}
                multiple
                startIcon={<Icon type="leagues" className="w-[18px] h-[18px]" />}
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={async ({ search, page, limit }) => {
                    const result = await api.leagues({ search, page, limit })
                    return {
                        ...result,
                        data: result.data.map((league: any) => ({
                            value: String(league.id),
                            label: league.shortName || league.name,
                            subtitle: league.name,
                        })),
                    }
                }}
            />

            <AsyncSelect
                queryKey="leaderboard-teams"
                placeholder="Select team"
                value={selectedTeamIds}
                onChange={(value) => setSelectedTeamIds(Array.isArray(value) ? value : value ? [value] : [])}
                multiple
                startIcon={<Icon type="teams" className="w-[18px] h-[18px]" />}
                className="w-full lg:flex-[1_1_32%]"
                loadOptions={async ({ search, page, limit }) => {
                    const result = await api.teams({ search, page, limit })
                    return {
                        ...result,
                        data: result.data.map((team: any) => ({
                            value: String(team.id),
                            label: team.name,
                            subtitle: team.leagues?.[0]?.name ?? null,
                            imageUrl: getTeamLogo(team.logo),
                        })),
                    }
                }}
            />
        </div>
    )

    return (
        <PageContent
            title={landingRegionName ? `${landingRegionName} Pro Player Leaderboard` : 'Leaderboard'}
            subtitle={
                landingRegionName
                    ? `Top ranked professional players on ${landingRegionName} (${landingRegion})`
                    : 'Top ranked professional players across all regions'
            }
            freshness={data?.pages[0]?.meta.freshness ?? null}
            filters={filterBar}
        >
            <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
                <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        Rank
                    </div>
                    <div className="flex-1 min-w-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        Player
                    </div>
                    <div className="w-[80px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        Region
                    </div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        Rating
                    </div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        WR
                    </div>
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        Team
                    </div>
                    <div className="w-[110px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">
                        League
                    </div>
                </div>

                {isLoading && items.length === 0 && (
                    <div className="flex justify-center py-10">
                        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                )}

                {items.length > 0 && (
                    <VirtualList
                        items={items}
                        estimateSize={52}
                        renderItem={(row, i) => <LeaderboardRow row={row} index={i} showLeague />}
                    />
                )}

                {items.length === 0 && !isLoading && <EmptyState message="No players found" icon="leaderboard" />}

                <LoadMore hasMore={hasNextPage} loading={isFetchingNextPage} onClick={() => fetchNextPage()} />
            </div>
        </PageContent>
    )
}
