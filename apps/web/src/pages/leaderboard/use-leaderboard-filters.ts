import { useCallback } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { isRole, SUMMONER_REGIONS, type LeaderboardQuery } from '@prosbase/shared'

type ListKey = 'region' | 'role' | 'country' | 'league' | 'team'
export type HasTeamFilter = 'true' | 'false' | null

// A shared or hand-edited link may carry anything; only values the filters offer are applied.
const COUNTRY_CODE = /^[A-Za-z]{2}$/
const NUMERIC_ID = /^\d+$/

function isRegionCode(code: string) {
    return SUMMONER_REGIONS.some((region) => region.code === code)
}

function toggle(values: string[], value: string) {
    return values.includes(value) ? values.filter((item) => item !== value) : [...values, value]
}

// The filters live in the address so a filtered leaderboard can be shared and the back button
// steps through filter changes. /leaderboards/:region is an indexable landing page for exactly
// one region, so there the path owns the region and a region change navigates.
export function useLeaderboardFilters() {
    const { region: regionParam } = useParams()
    const [searchParams, setSearchParams] = useSearchParams()
    const navigate = useNavigate()

    const landingRegion = regionParam ? regionParam.toUpperCase() : null
    const landingRegionName = SUMMONER_REGIONS.find((entry) => entry.code === landingRegion)?.name ?? null
    const isUnknownRegion = landingRegion !== null && landingRegionName === null

    const regions = landingRegion ? [landingRegion] : searchParams.getAll('region').filter(isRegionCode)
    const roles = searchParams.getAll('role').filter(isRole)
    const countries = searchParams.getAll('country').filter((code) => COUNTRY_CODE.test(code))
    const leagues = searchParams.getAll('league').filter((id) => NUMERIC_ID.test(id))
    const teams = searchParams.getAll('team').filter((id) => NUMERIC_ID.test(id))
    const hasTeamParam = searchParams.get('hasTeam')
    const hasTeam: HasTeamFilter = hasTeamParam === 'true' || hasTeamParam === 'false' ? hasTeamParam : null
    const women = searchParams.get('women') === 'true'

    const update = useCallback(
        (change: (next: URLSearchParams) => void) =>
            setSearchParams((current) => {
                const next = new URLSearchParams(current)
                change(next)
                return next
            }),
        [setSearchParams],
    )

    const setList = useCallback(
        (key: ListKey, values: string[]) =>
            update((next) => {
                next.delete(key)
                values.forEach((value) => next.append(key, value))
            }),
        [update],
    )

    const toggleRegion = (code: string) => {
        if (!landingRegion) return setList('region', toggle(regions, code))
        const path = code === landingRegion ? '/leaderboards' : `/leaderboards/${code.toLowerCase()}`
        void navigate({ pathname: path, search: searchParams.toString() })
    }

    const clearRegions = () => {
        if (landingRegion) return void navigate({ pathname: '/leaderboards', search: searchParams.toString() })
        setList('region', [])
    }

    // A new object each render is fine: the query key is compared by value.
    const filters: LeaderboardQuery = {}
    if (regions.length > 0) filters.region = regions
    if (roles.length > 0) filters.role = roles
    if (countries.length > 0) filters.country = countries
    if (leagues.length > 0) filters.league = leagues
    if (teams.length > 0) filters.team = teams
    if (hasTeam) filters.hasTeam = hasTeam
    if (women) filters.women = true

    return {
        landingRegion,
        landingRegionName,
        isUnknownRegion,
        filters,
        regions,
        roles,
        countries,
        leagues,
        teams,
        hasTeam,
        women,
        toggleRegion,
        clearRegions,
        toggleRole: (role: string) => setList('role', toggle(roles, role)),
        setCountries: (values: string[]) => setList('country', values),
        setLeagues: (values: string[]) => setList('league', values),
        setTeams: (values: string[]) => setList('team', values),
        setHasTeam: (value: HasTeamFilter) => update((next) => (value ? next.set('hasTeam', value) : next.delete('hasTeam'))),
        toggleWomen: () => update((next) => (women ? next.delete('women') : next.set('women', 'true'))),
    }
}

export type LeaderboardFilterState = ReturnType<typeof useLeaderboardFilters>
