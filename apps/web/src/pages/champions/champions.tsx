import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Card, Spinner } from '@heroui/react'
import { map, sortBy, filter } from 'lodash-es'
import { useDebounce } from 'use-debounce'
import { fetchChampions, getLatestVersion, getChampionIcon } from '@/lib/ddragon.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'

export function ChampionsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const { data: version } = useQuery({
        queryKey: ['ddragon-version'],
        queryFn: getLatestVersion,
        staleTime: Infinity,
    })

    const { data: champData, isLoading, isError } = useQuery({
        queryKey: ['ddragon-champions', version],
        queryFn: fetchChampions,
        enabled: !!version,
        staleTime: Infinity,
    })

    const items = useMemo(() => {
        if (!champData) return []
        const list = Object.values(champData)
        const sorted = sortBy(list, 'name')
        if (!debouncedSearch) return sorted
        return filter(sorted, (c: any) => 
            c.name.toLowerCase().includes(debouncedSearch.toLowerCase()) || 
            c.id.toLowerCase().includes(debouncedSearch.toLowerCase())
        )
    }, [champData, debouncedSearch])

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between px-2">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Champions</h1>
                    <p className="text-[10px] font-bold text-pb-white/30 uppercase tracking-[0.2em] italic">Full Roster of League of Legends</p>
                </div>
                <div className="bg-pb-graymid rounded-xl border border-white/5 flex items-center px-4 h-12 group focus-within:border-brand-500/50 transition-all shadow-2xl">
                    <input 
                        type="text" 
                        placeholder="Search champion..." 
                        className="bg-transparent border-none outline-none text-xs font-black text-white placeholder-white/20 uppercase italic w-48"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <Icon type="search" className="w-4 h-4 text-white/20 group-focus-within:text-brand-500 transition-colors" />
                </div>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-3">
                {version && items.map((champ: any) => (
                    <Link key={champ.key} to={`/champions/${champ.id}`}>
                        <Card className="bg-pb-graymid border border-white/[0.02] p-1.5 flex flex-col items-center gap-2 group hover:border-brand-500/50 transition-all rounded-2xl shadow-xl hover:-translate-y-1">
                            <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-white/10 shadow-inner">
                                <img 
                                    src={getChampionIcon(champ.id, version)} 
                                    className="w-full h-full object-cover transition-all duration-500 grayscale-[30%] group-hover:grayscale-0 group-hover:scale-110" 
                                    alt={champ.name} 
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-60 group-hover:opacity-0 transition-opacity" />
                            </div>
                            <span className="text-[10px] font-black text-white uppercase tracking-tight text-center py-0.5 truncate w-full px-1">{champ.name}</span>
                        </Card>
                    </Link>
                ))}

                {items.length === 0 && !isLoading && (
                    <div className="col-span-full py-20 text-center bg-pb-graymid rounded-[32px] border border-white/5 italic font-black uppercase text-white/10 text-2xl tracking-tighter">
                        Champion not found
                    </div>
                )}
            </div>
        </div>
    )
}
