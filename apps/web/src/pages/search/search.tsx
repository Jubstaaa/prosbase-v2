import { Spinner } from '@heroui/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { EmptyState } from '@/components/ui/empty-state.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { MIN_SEARCH_LENGTH, useSearch } from '@/hooks/use-search.ts'
import { formatRank } from '@/lib/format.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/images.ts'
import { getChampionIcon, getProfileIconUrl } from '@/lib/lol/ddragon.ts'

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

            {isSearchable && teams.length > 0 && (
                <SearchSection count={teams.length} title="Teams">
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                        {teams.map(team => (
                            <Link
                                className="group flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all h-full"
                                key={team.id}
                                to={`/teams/${team.slug}`}>
                                <div className="w-14 h-14 flex items-center justify-center flex-shrink-0">
                                    {team.logo ? (
                                        <img
                                            alt={team.name}
                                            className="w-14 h-14 object-contain group-hover:scale-110 transition-transform"
                                            referrerPolicy="no-referrer"
                                            src={getTeamLogo(team.logo)}
                                        />
                                    ) : (
                                        <div className="w-14 h-14 rounded-xl bg-white/5 flex items-center justify-center">
                                            <Icon
                                                className="w-7 h-7 text-white/15"
                                                type="teams"
                                            />
                                        </div>
                                    )}
                                </div>
                                <span className="text-[13px] font-bold text-center truncate w-full leading-tight">
                                    {team.name}
                                </span>
                                <div className="flex items-center gap-1 w-full justify-center min-w-0 mt-auto">
                                    <span className="text-3xs font-medium text-white/50 truncate">
                                        {team.shortName ??
                                            team.regionCode ??
                                            ''}
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && players.length > 0 && (
                <SearchSection count={players.length} title="Players">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {players.map(player => (
                            <Link
                                className="flex bg-pb-graymid rounded-xl overflow-hidden border border-white/5 hover:border-white/10 transition-colors h-[88px]"
                                key={player.id}
                                to={`/player/${player.slug}`}>
                                <img
                                    alt={player.rosterName ?? ''}
                                    className="object-cover object-top bg-[#151515] w-[88px] h-[88px] flex-shrink-0"
                                    referrerPolicy="no-referrer"
                                    src={getPlayerImage(player.photo)}
                                />
                                <div className="flex-1 min-w-0 flex flex-col">
                                    <div className="flex px-3 py-2.5 items-center gap-2 border-b border-white/5 min-w-0">
                                        <span className="text-sm font-bold truncate flex-1 min-w-0">
                                            {player.rosterName}
                                        </span>
                                        {player.role && (
                                            <RoleIcon
                                                className="h-5 w-5 flex-shrink-0 fill-brand-500"
                                                role={player.role}
                                            />
                                        )}
                                    </div>
                                    <div className="flex px-3 py-2 items-center gap-1.5 min-w-0 flex-1">
                                        {player.team ? (
                                            <>
                                                {player.team.logo && (
                                                    <img
                                                        alt={player.team.name}
                                                        className="w-4 h-4 object-contain flex-shrink-0"
                                                        referrerPolicy="no-referrer"
                                                        src={getTeamLogo(
                                                            player.team.logo
                                                        )}
                                                    />
                                                )}
                                                <span className="text-xs text-white/60 truncate min-w-0">
                                                    {player.team.name}
                                                </span>
                                            </>
                                        ) : (
                                            <span className="text-xs text-white/50">
                                                Free Agent
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && summoners.length > 0 && (
                <SearchSection count={summoners.length} title="Riot IDs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {summoners.map(summoner => (
                            <Link
                                className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                                key={summoner.id}
                                to={
                                    summoner.player
                                        ? `/player/${summoner.player.slug}`
                                        : `/create-profile?ghost_name=${encodeURIComponent(`${summoner.gameName}#${summoner.tagLine}`)}`
                                }>
                                {summoner.profileIcon ? (
                                    <img
                                        alt={summoner.gameName}
                                        className="w-8 h-8 shrink-0 rounded-lg object-cover"
                                        referrerPolicy="no-referrer"
                                        src={getProfileIconUrl(
                                            summoner.profileIcon
                                        )}
                                    />
                                ) : (
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                                        <Icon
                                            className="w-4 h-4"
                                            type="ghosts"
                                        />
                                    </span>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">
                                        {summoner.gameName}
                                        <span className="text-white/50">
                                            #{summoner.tagLine}
                                        </span>
                                    </p>
                                    <p className="text-3xs text-white/50 truncate">
                                        {summoner.previousName
                                            ? `formerly ${summoner.previousName} · ${summoner.region}`
                                            : [
                                                  summoner.player?.rosterName,
                                                  summoner.rank
                                                      ? formatRank(
                                                            summoner.rank
                                                        )
                                                      : null,
                                                  summoner.region,
                                              ]
                                                  .filter(Boolean)
                                                  .join(' · ')}
                                    </p>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && leagues.length > 0 && (
                <SearchSection count={leagues.length} title="Leagues">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {leagues.map(league => (
                            <Link
                                className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                                key={league.id}
                                to={`/leagues/${league.slug}`}>
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                                    <Icon className="w-4 h-4" type="leagues" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">
                                        {league.name}
                                    </p>
                                    {league.regionCode && (
                                        <p className="text-3xs text-white/50">
                                            {league.regionCode}
                                        </p>
                                    )}
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && champions.length > 0 && (
                <SearchSection count={champions.length} title="Champions">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {champions.map(champion => (
                            <Link
                                className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                                key={champion.id}
                                to={`/champions/${champion.id}`}>
                                <img
                                    alt={champion.name}
                                    className="w-8 h-8 shrink-0 rounded-lg object-cover"
                                    referrerPolicy="no-referrer"
                                    src={getChampionIcon(`${champion.id}.png`)}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">
                                        {champion.name}
                                    </p>
                                    {champion.title && (
                                        <p className="text-3xs text-white/50 truncate">
                                            {champion.title}
                                        </p>
                                    )}
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && !isFetching && !isError && !hasResults && (
                <EmptyState
                    icon="search"
                    message={`No results found for "${debouncedSearch}"`}
                />
            )}
        </PageContent>
    )
}

function SearchSection({
    children,
    count,
    title,
}: {
    children: React.ReactNode
    count: number
    title: string
}) {
    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 className="text-xs font-black text-white/50 uppercase tracking-[0.2em]">
                    {title}
                </h2>
                <span className="text-2xs font-medium text-white/50">
                    {count}
                </span>
            </div>
            {children}
        </section>
    )
}
