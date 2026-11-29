import type { LeaderboardQuery } from '@prosbase/shared/player'

import { isRole, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { useCallback } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { useSearchParamsUpdate } from '@/lib/url-state.ts'

export type HasTeamFilter = 'false' | 'true' | null
type ListKey = 'country' | 'league' | 'region' | 'role' | 'team'

const COUNTRY_CODE = /^[a-z]{2}$/i
const NUMERIC_ID = /^\d+$/

export type LeaderboardFilterState = ReturnType<typeof useLeaderboardFilters>

export function useLeaderboardFilters() {
    const { region: regionParam } = useParams()
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()

    const landingRegion = regionParam ? regionParam.toUpperCase() : null
    const landingRegionName =
        SUMMONER_REGIONS.find(entry => entry.code === landingRegion)?.name ??
        null
    const isUnknownRegion = landingRegion !== null && landingRegionName === null

    const { countries, hasTeam, leagues, regions, roles, teams, women } =
        parseFilters(searchParams, landingRegion)

    const update = useSearchParamsUpdate()

    const setList = useCallback(
        (key: ListKey, values: string[]) => {
            update(next => {
                next.delete(key)
                values.forEach(value => {
                    next.append(key, value)
                })
            })
        },
        [update]
    )

    const toggleRegion = (code: string) => {
        if (!landingRegion) {
            setList('region', toggle(regions, code))
            return
        }
        const path =
            code === landingRegion
                ? '/leaderboards'
                : `/leaderboards/${code.toLowerCase()}`
        void navigate({ pathname: path, search: searchParams.toString() })
    }

    const clearRegions = () => {
        if (landingRegion)
            return void navigate({
                pathname: '/leaderboards',
                search: searchParams.toString(),
            })
        setList('region', [])
    }

    const filters = buildQuery({
        countries,
        hasTeam,
        leagues,
        regions,
        roles,
        teams,
        women,
    })

    return {
        clearRegions,
        countries,
        filters,
        hasTeam,
        isUnknownRegion,
        landingRegion,
        landingRegionName,
        leagues,
        regions,
        roles,
        setCountries: (values: string[]) => {
            setList('country', values)
        },
        setHasTeam: (value: HasTeamFilter) => {
            update(next => {
                if (value) next.set('hasTeam', value)
                else next.delete('hasTeam')
            })
        },
        setLeagues: (values: string[]) => {
            setList('league', values)
        },
        setTeams: (values: string[]) => {
            setList('team', values)
        },
        teams,
        toggleRegion,
        toggleRole: (role: string) => {
            setList('role', toggle(roles, role))
        },
        toggleWomen: () => {
            update(next => {
                if (women) next.delete('women')
                else next.set('women', 'true')
            })
        },
        women,
    }
}

function buildQuery({
    countries,
    hasTeam,
    leagues,
    regions,
    roles,
    teams,
    women,
}: ReturnType<typeof parseFilters>) {
    const filters: LeaderboardQuery = {}
    if (regions.length > 0) filters.region = regions
    if (roles.length > 0) filters.role = roles
    if (countries.length > 0) filters.country = countries
    if (leagues.length > 0) filters.league = leagues
    if (teams.length > 0) filters.team = teams
    if (hasTeam) filters.hasTeam = hasTeam
    if (women) filters.women = true

    return filters
}

function isRegionCode(code: string) {
    return SUMMONER_REGIONS.some(region => region.code === code)
}

function parseFilters(
    searchParams: URLSearchParams,
    landingRegion: null | string
) {
    const regions = landingRegion
        ? [landingRegion]
        : searchParams.getAll('region').filter(isRegionCode)
    const roles = searchParams.getAll('role').filter(isRole)
    const countries = searchParams
        .getAll('country')
        .filter(code => COUNTRY_CODE.test(code))
    const leagues = searchParams
        .getAll('league')
        .filter(id => NUMERIC_ID.test(id))
    const teams = searchParams.getAll('team').filter(id => NUMERIC_ID.test(id))
    const hasTeamParam = searchParams.get('hasTeam')
    const hasTeam: HasTeamFilter =
        hasTeamParam === 'true' || hasTeamParam === 'false'
            ? hasTeamParam
            : null
    const women = searchParams.get('women') === 'true'

    return { countries, hasTeam, leagues, regions, roles, teams, women }
}

function toggle(values: string[], value: string) {
    return values.includes(value)
        ? values.filter(item => item !== value)
        : [...values, value]
}
