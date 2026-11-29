import { Spinner } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { Icon } from '@/components/icons/icon.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { MIN_SEARCH_LENGTH, useSearch } from '@/hooks/use-search.ts'

import {
    ChampionsSection,
    LeaguesSection,
    PlayersSection,
    SummonersSection,
    TeamsSection,
} from './search-sections.tsx'

export function SearchPage() {
    const [searchParams] = useSearchParams()
    const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
    const inputRef = useRef<HTMLInputElement | null>(null)

    const {
        data: results,
        isError,
        isFetching,
        isSearchable,
        term: debouncedSearch,
    } = useSearch(search)

    useEffect(() => {
        inputRef.current?.focus()
    }, [])

    const players = results?.players ?? []
    const teams = results?.teams ?? []
    const leagues = results?.leagues ?? []
    const champions = results?.champions ?? []
    const summoners = results?.summoners ?? []
    const hasResults =
        players.length > 0 ||
        teams.length > 0 ||
        leagues.length > 0 ||
        champions.length > 0 ||
        summoners.length > 0

    const filterContent = (
        <SearchInput
            className="w-full"
            endContent={
                isFetching ? (
                    <Spinner
                        className="text-brand-500"
                        color="current"
                        size="sm"
                    />
                ) : (
                    <Icon className="w-4 h-4" type="search" />
                )
            }
            inputRef={inputRef}
            label="Search Prosbase"
            onChange={setSearch}
            placeholder="Search players, teams, leagues, champions or a Riot ID"
            value={search}
        />
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle="Find pro players, teams, leagues, champions or a Riot ID"
            title="Search">
            {!isSearchable && (
                <EmptyState
                    icon="search"
                    message={`Type at least ${MIN_SEARCH_LENGTH} characters to search`}
                />
            )}

            {isSearchable && isError && !isFetching && <ErrorMessage />}

            {isSearchable && isFetching && !hasResults && (
                <div className="flex justify-center py-12">
                    <Spinner className="text-brand-500" color="current" />
                </div>
            )}

            {isSearchable && <TeamsSection teams={teams} />}

            {isSearchable && <PlayersSection players={players} />}

            {isSearchable && <SummonersSection summoners={summoners} />}

            {isSearchable && <LeaguesSection leagues={leagues} />}

            {isSearchable && <ChampionsSection champions={champions} />}

            {isSearchable && !isFetching && !isError && !hasResults && (
                <EmptyState
                    icon="search"
                    message={`No results found for "${debouncedSearch}"`}
                />
            )}
        </PageContent>
    )
}
