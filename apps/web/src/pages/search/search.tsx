import { useState, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Input, Avatar, Card } from '@heroui/react'
import { get } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { Icon } from '@/components/icons.tsx'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'

export function SearchPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const query = searchParams.get('q') || ''
    const [inputValue, setInputValue] = useState(query)

    const { data: response, isLoading } = useQuery({
        queryKey: ['search', query],
        queryFn: () => api.search(query),
        enabled: query.length >= 2,
    })

    const handleSearch = useCallback((value: string) => {
        setInputValue(value)
        if (value.length >= 2) {
            setSearchParams({ q: value })
        } else {
            setSearchParams({})
        }
    }, [setSearchParams])

    const players = get(response, 'players', []) as any[]
    const teams = get(response, 'teams', []) as any[]

    return (
        <div className="flex flex-col gap-8 max-w-4xl mx-auto">
            <div className="flex flex-col gap-2">
                <h1 className="text-3xl font-black italic text-white uppercase tracking-tighter">Search</h1>
                <p className="text-pb-white/40 font-bold uppercase tracking-widest text-xs italic">Find your favorite players and teams</p>
            </div>

            <div className="relative">
                <Input
                    placeholder="Type to search (e.g. Faker, T1...)"
                    value={inputValue}
                    onChange={(e) => handleSearch(e.target.value)}
                    className="h-16"
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2">
                    {isLoading ? <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /> : <Icon type="search" className="w-6 h-6 text-white/20" />}
                </div>
            </div>

            <div className="flex flex-col gap-10 mt-4">
                {query.length < 2 ? (
                    <div className="py-20 text-center flex flex-col items-center gap-4 opacity-20">
                        <Icon type="search" className="w-16 h-16" />
                        <span className="text-sm font-black uppercase tracking-[0.3em] italic">Start typing to search</span>
                    </div>
                ) : isLoading ? (
                    <div className="py-20 flex flex-col items-center gap-4">
                        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                        <span className="font-bold uppercase italic text-xs tracking-widest text-white/40">Searching database...</span>
                    </div>
                ) : (
                    <>
                        {/* Teams Section */}
                        {teams.length > 0 && (
                            <div className="flex flex-col gap-4">
                                <h2 className="text-xs font-black text-white/30 uppercase tracking-[0.2em] italic ml-2">Teams ({teams.length})</h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {teams.map((team) => (
                                        <Link key={team.id} to={`/teams/${team.slug}`}>
                                            <Card className="bg-pb-graymid border border-white/[0.02] p-4 flex flex-row items-center gap-4 shadow-xl rounded-2xl transition-all hover:scale-[1.02]">
                                                <div className="w-12 h-12 bg-pb-graydark rounded-xl flex items-center justify-center p-2 border border-white/5">
                                                    {team.logo ? <img src={team.logo} className="w-full h-full object-contain" alt="" /> : <div className="w-full h-full bg-white/5 rounded-lg" />}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-base font-black text-white uppercase tracking-tight italic">{team.name}</span>
                                                    <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">League of Legends</span>
                                                </div>
                                                <div className="ml-auto opacity-20">
                                                    <Icon type="arrow-right" className="w-4 h-4 text-white" />
                                                </div>
                                            </Card>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Players Section */}
                        {players.length > 0 && (
                            <div className="flex flex-col gap-4">
                                <h2 className="text-xs font-black text-white/30 uppercase tracking-[0.2em] italic ml-2">Players ({players.length})</h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {players.map((player) => (
                                        <Link key={player.id} to={`/player/${player.slug}`}>
                                            <Card className="bg-pb-graymid border border-white/[0.02] p-4 flex flex-row items-center gap-4 shadow-xl rounded-2xl transition-all hover:scale-[1.02]">
                                                <div className="relative">
                                                    <Avatar className="w-12 h-12 rounded-xl bg-pb-graydark border border-white/5">
                                                        <span className="text-[10px] font-black">{player.rosterName.substring(0, 2)}</span>
                                                    </Avatar>
                                                    <div className="absolute -bottom-1 -right-1 bg-pb-graymid border border-white/10 rounded-sm w-4 h-4 flex items-center justify-center text-[9px] font-black text-white">
                                                        <RoleIcon role={player.role} width={10} height={10} />
                                                    </div>
                                                </div>
                                                <div className="flex flex-col">
                                                    <div className="flex items-center gap-2">
                                                        <Flag code={player.nationalities?.[0]?.code} className="w-4 h-2.5" />
                                                        <span className="text-base font-black text-white uppercase tracking-tight italic">{player.rosterName}</span>
                                                    </div>
                                                    <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">
                                                        {player.team?.name || 'Free Agent'}
                                                    </span>
                                                </div>
                                                <div className="ml-auto opacity-20">
                                                    <Icon type="arrow-right" className="w-4 h-4 text-white" />
                                                </div>
                                            </Card>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}

                        {teams.length === 0 && players.length === 0 && (
                            <div className="py-20 text-center bg-pb-graymid rounded-[32px] border border-white/5">
                                <span className="text-white/20 font-black uppercase italic tracking-widest">No results found for "{query}"</span>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
