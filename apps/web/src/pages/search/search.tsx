import { Spinner } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { Icon } from '@/components/icons/icon.tsx'
import { EmptyState } from '@/components/shared/empty-state.tsx'
import { ErrorMessage } from '@/components/shared/error-message.tsx'
import { PageContent } from '@/components/shared/page-content.tsx'
import { MIN_SEARCH_LENGTH, useSearch } from '@/hooks/use-search.ts'

import {
    ChampionsSection,
    LeaguesSection,
    PlayersSection,
    SummonersSection,
    TeamsSection,
} from './search-sections.tsx'

type SearchResultsData = ReturnType<typeof useSearch>['data']

interface SearchResultsProps {
    isError: boolean
    isFetching: boolean
    isSearchable: boolean
    results: SearchResultsData
    term: string
}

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
            <SearchResults
                isError={isError}
                isFetching={isFetching}
                isSearchable={isSearchable}
                results={results}
                term={debouncedSearch}
            />
        </PageContent>
    )
}

function resultGroups(results: SearchResultsData) {
    return {
        champions: results?.champions ?? [],
        leagues: results?.leagues ?? [],
        players: results?.players ?? [],
        summoners: results?.summoners ?? [],
        teams: results?.teams ?? [],
    }
}

function SearchResults({
    isError,
    isFetching,
    isSearchable,
    results,
    term,
}: SearchResultsProps) {
    const { champions, leagues, players, summoners, teams } =
        resultGroups(results)
    const hasResults = [champions, leagues, players, summoners, teams].some(
        group => group.length > 0
    )

    if (!isSearchable) {
        return (
            <EmptyState
                icon="search"
                message={`Type at least ${MIN_SEARCH_LENGTH} characters to search`}
            />
        )
    }

    return (
        <>
            {isError && !isFetching && <ErrorMessage />}

            {isFetching && !hasResults && (
                <div className="flex justify-center py-12">
                    <Spinner className="text-brand-500" color="current" />
                </div>
            )}

            <TeamsSection teams={teams} />
            <PlayersSection players={players} />
            <SummonersSection summoners={summoners} />
            <LeaguesSection leagues={leagues} />
            <ChampionsSection champions={champions} />

            {!isFetching && !isError && !hasResults && (
                <EmptyState
                    icon="search"
                    message={`No results found for "${term}"`}
                />
            )}
        </>
    )
}
