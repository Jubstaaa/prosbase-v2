import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { get } from 'lodash-es'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { api } from '@/lib/api.ts'
import { getPlayerImage, getTeamLogo } from '@/lib/utils.ts'

function SearchSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 className="text-xs font-black text-white/30 uppercase tracking-[0.2em]">{title}</h2>
                <span className="text-[11px] font-medium text-white/35">{count}</span>
            </div>
            {children}
        </section>
    )
}

export function SearchPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const query = searchParams.get('q') || ''
    const [search, setSearch] = useState(query)
    const [debouncedSearch] = useDebounce(search, 700)
    const inputRef = useRef<HTMLInputElement | null>(null)

    useEffect(() => {
        inputRef.current?.focus()
    }, [])

    useEffect(() => {
        if (search !== query) {
            setSearch(query)
        }
    }, [query, search])

    useEffect(() => {
        const trimmedSearch = debouncedSearch.trim()
        const currentQuery = query.trim()

        if (trimmedSearch === currentQuery) return

        if (trimmedSearch.length >= 2) {
            setSearchParams({ q: trimmedSearch }, { replace: true })
            return
        }

        if (currentQuery.length > 0) {
            setSearchParams({}, { replace: true })
        }
    }, [debouncedSearch, query, setSearchParams])

    const { data: response, isLoading, isError } = useQuery({
        queryKey: ['search', query],
        queryFn: () => api.search(query),
        enabled: query.trim().length >= 2,
    })

    const players = useMemo(() => get(response, 'players', []) as any[], [response])
    const teams = useMemo(() => get(response, 'teams', []) as any[], [response])

    if (isError) return <ErrorMessage />

    const filterContent = (
        <div className="relative w-full">
            <input
                ref={inputRef}
                type="text"
                placeholder="Search players or teams"
                className="w-full bg-pb-graydark border border-white/5 rounded-xl px-4 pr-12 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30">
                {isLoading ? (
                    <div className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                ) : (
                    <Icon type="search" className="w-4 h-4" />
                )}
            </div>
        </div>
    )

    const showPrompt = search.trim().length < 2 && query.trim().length < 2
    const showEmpty = query.trim().length >= 2 && !isLoading && teams.length === 0 && players.length === 0

    return (
        <PageContent
            title="Search"
            subtitle="Find pro players and esports organizations"
            filters={filterContent}
        >
            {showPrompt && (
                <EmptyState message="Type at least 2 characters to search" icon="search" />
            )}

            {isLoading && (
                <div className="flex justify-center py-12">
                    <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}

            {!isLoading && teams.length > 0 && (
                <SearchSection title="Teams" count={teams.length}>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                        {teams.map((team: any) => (
                            <Link
                                key={team.id}
                                to={`/teams/${team.slug}`}
                                className="group flex flex-col items-center gap-2.5 bg-pb-graymid border border-white/5 rounded-2xl p-4 hover:border-brand-500/30 hover:-translate-y-0.5 transition-all h-full"
                            >
                                <div className="w-14 h-14 flex items-center justify-center flex-shrink-0">
                                    {team.logo ? (
                                        <img referrerPolicy="no-referrer"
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
                                    <Icon type="leagues" className="w-3 h-3 text-white/30 flex-shrink-0" />
                                    <span className="text-[10px] font-medium text-white/30 truncate">
                                        {team.leagues?.[0]?.name ?? 'No League'}
                                    </span>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {!isLoading && players.length > 0 && (
                <SearchSection title="Players" count={players.length}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {players.map((player: any) => (
                            <Link
                                key={player.id}
                                to={`/player/${player.slug}`}
                                className="flex bg-pb-graymid rounded-xl overflow-hidden border border-white/5 hover:border-white/10 transition-colors h-[88px]"
                            >
                                <img referrerPolicy="no-referrer"
                                    src={getPlayerImage(player.photo)}
                                    className="object-cover object-top bg-[#151515] w-[88px] h-[88px] flex-shrink-0"
                                    alt={player.rosterName}
                                />
                                <div className="flex-1 min-w-0 flex flex-col">
                                    <div className="flex px-3 py-2.5 items-center gap-2 border-b border-white/5 min-w-0">
                                        <span className="text-sm font-bold truncate flex-1 min-w-0">{player.rosterName}</span>
                                        <RoleIcon role={player.role} className="h-5 w-5 flex-shrink-0 fill-brand-500" />
                                    </div>
                                    <div className="flex px-3 py-2 items-center gap-1.5 min-w-0 flex-1">
                                        {player.team ? (
                                            <>
                                                {player.team.logo && (
                                                    <img referrerPolicy="no-referrer"
                                                        src={getTeamLogo(player.team.logo)}
                                                        className="w-4 h-4 object-contain flex-shrink-0"
                                                        alt={player.team.name}
                                                    />
                                                )}
                                                <span className="text-xs text-white/60 truncate min-w-0">
                                                    {player.team.name}
                                                </span>
                                            </>
                                        ) : (
                                            <span className="text-xs text-white/25">Free Agent</span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </SearchSection>
            )}

            {showEmpty && (
                <EmptyState message={`No results found for "${query}"`} icon="search" />
            )}
        </PageContent>
    )
}
