import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { api } from '@/lib/api.ts'
import { getChampionIcon, getProfileIconUrl } from '@/lib/ddragon.ts'
import { formatRank, getPlayerImage, getTeamLogo } from '@/lib/utils.ts'

const MIN_QUERY_LENGTH = 2
const DEBOUNCE_MS = 250

function SearchSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 className="text-xs font-black text-white/50 uppercase tracking-[0.2em]">{title}</h2>
                <span className="text-[11px] font-medium text-white/50">{count}</span>
            </div>
            {children}
        </section>
    )
}

export function SearchPage() {
    const [searchParams] = useSearchParams()
    const [search, setSearch] = useState(() => searchParams.get('q') ?? '')
    const [debouncedSearch] = useDebounce(search.trim(), DEBOUNCE_MS)
    const inputRef = useRef<HTMLInputElement | null>(null)

    const isSearchable = debouncedSearch.length >= MIN_QUERY_LENGTH

    const {
        data: results,
        isFetching,
        isError,
    } = useQuery({
        queryKey: ['search', debouncedSearch],
        queryFn: () => api.search(debouncedSearch),
        enabled: isSearchable,
        placeholderData: (previous) => previous,
    })

    useEffect(() => {
        inputRef.current?.focus()
    }, [])

    const players = results?.players ?? []
    const teams = results?.teams ?? []
    const leagues = results?.leagues ?? []
    const champions = results?.champions ?? []
    const summoners = results?.summoners ?? []
    const hasResults = players.length > 0 || teams.length > 0 || leagues.length > 0 || champions.length > 0 || summoners.length > 0

    const filterContent = (
        <div className="relative w-full">
            <input
                ref={inputRef}
                type="text"
                placeholder="Search players, teams, leagues, champions or a Riot ID"
                className="w-full bg-pb-graydark border border-white/5 rounded-xl px-4 pr-12 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30">
                {isFetching ? (
                    <div className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                ) : (
                    <Icon type="search" className="w-4 h-4" />
                )}
            </div>
        </div>
    )

    return (
        <PageContent title="Search" subtitle="Find pro players, teams, leagues, champions or a Riot ID" filters={filterContent}>
            {!isSearchable && <EmptyState message={`Type at least ${MIN_QUERY_LENGTH} characters to search`} icon="search" />}

            {isSearchable && isError && !isFetching && <ErrorMessage />}

            {isSearchable && isFetching && !hasResults && (
                <div className="flex justify-center py-12">
                    <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}

            {isSearchable && teams.length > 0 && (
                <SearchSection title="Teams" count={teams.length}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                        {teams.map((team) => (
                            <Link
                                key={team.id}
                                to={`/teams/${team.slug}`}
                                className="group flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all h-full"
                            >
                                <div className="w-14 h-14 flex items-center justify-center flex-shrink-0">
                                    {team.logo ? (
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={getTeamLogo(team.logo)}
                                            className="w-14 h-14 object-contain group-hover:scale-110 transition-transform"
                                            alt={team.name}
                                        />
                                    ) : (
                                        <div className="w-14 h-14 rounded-xl bg-white/5 flex items-center justify-center">
                                            <Icon type="teams" className="w-7 h-7 text-white/15" />
                                        </div>
                                    )}
                                </div>
                                <span className="text-[13px] font-bold text-center truncate w-full leading-tight">{team.name}</span>
                                <div className="flex items-center gap-1 w-full justify-center min-w-0 mt-auto">
                                    <span className="text-[10px] font-medium text-white/50 truncate">
                                        {team.shortName ?? team.regionCode ?? ''}
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && players.length > 0 && (
                <SearchSection title="Players" count={players.length}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {players.map((player) => (
                            <Link
                                key={player.id}
                                to={`/player/${player.slug}`}
                                className="flex bg-pb-graymid rounded-xl overflow-hidden border border-white/5 hover:border-white/10 transition-colors h-[88px]"
                            >
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getPlayerImage(player.photo)}
                                    className="object-cover object-top bg-[#151515] w-[88px] h-[88px] flex-shrink-0"
                                    alt={player.rosterName ?? ''}
                                />
                                <div className="flex-1 min-w-0 flex flex-col">
                                    <div className="flex px-3 py-2.5 items-center gap-2 border-b border-white/5 min-w-0">
                                        <span className="text-sm font-bold truncate flex-1 min-w-0">{player.rosterName}</span>
                                        {player.role && <RoleIcon role={player.role} className="h-5 w-5 flex-shrink-0 fill-brand-500" />}
                                    </div>
                                    <div className="flex px-3 py-2 items-center gap-1.5 min-w-0 flex-1">
                                        {player.team ? (
                                            <>
                                                {player.team.logo && (
                                                    <img
                                                        referrerPolicy="no-referrer"
                                                        src={getTeamLogo(player.team.logo)}
                                                        className="w-4 h-4 object-contain flex-shrink-0"
                                                        alt={player.team.name}
                                                    />
                                                )}
                                                <span className="text-xs text-white/60 truncate min-w-0">{player.team.name}</span>
                                            </>
                                        ) : (
                                            <span className="text-xs text-white/50">Free Agent</span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && summoners.length > 0 && (
                <SearchSection title="Riot IDs" count={summoners.length}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {summoners.map((summoner) => (
                            <Link
                                key={summoner.id}
                                to={
                                    summoner.player
                                        ? `/player/${summoner.player.slug}`
                                        : `/create-profile?ghost_name=${encodeURIComponent(`${summoner.gameName}#${summoner.tagLine}`)}`
                                }
                                className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                            >
                                {summoner.profileIcon ? (
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={getProfileIconUrl(summoner.profileIcon)}
                                        className="w-8 h-8 shrink-0 rounded-lg object-cover"
                                        alt={summoner.gameName}
                                    />
                                ) : (
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                                        <Icon type="ghosts" className="w-4 h-4" />
                                    </span>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">
                                        {summoner.gameName}
                                        <span className="text-white/50">#{summoner.tagLine}</span>
                                    </p>
                                    <p className="text-[10px] text-white/50 truncate">
                                        {summoner.previousName
                                            ? `formerly ${summoner.previousName} · ${summoner.region}`
                                            : [
                                                  summoner.player?.rosterName,
                                                  summoner.rank ? formatRank(summoner.rank) : null,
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
                <SearchSection title="Leagues" count={leagues.length}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {leagues.map((league) => (
                            <Link
                                key={league.id}
                                to={`/leagues/${league.slug}`}
                                className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                            >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-white/25">
                                    <Icon type="leagues" className="w-4 h-4" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">{league.name}</p>
                                    {league.regionCode && <p className="text-[10px] text-white/50">{league.regionCode}</p>}
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && champions.length > 0 && (
                <SearchSection title="Champions" count={champions.length}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {champions.map((champion) => (
                            <Link
                                key={champion.id}
                                to={`/champions/${champion.id}`}
                                className="flex items-center gap-3 bg-pb-graymid border border-white/5 rounded-xl px-4 py-3 hover:border-brand-500/30 transition-colors"
                            >
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getChampionIcon(`${champion.id}.png`)}
                                    className="w-8 h-8 shrink-0 rounded-lg object-cover"
                                    alt={champion.name}
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="text-[13px] font-bold truncate">{champion.name}</p>
                                    {champion.title && <p className="text-[10px] text-white/50 truncate">{champion.title}</p>}
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {isSearchable && !isFetching && !isError && !hasResults && (
                <EmptyState message={`No results found for "${debouncedSearch}"`} icon="search" />
            )}
        </PageContent>
    )
}
