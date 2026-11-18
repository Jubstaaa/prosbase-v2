import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { fetchChampions, getChampionIcon, classIcon } from '@/lib/ddragon.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'

const GRID_COLUMNS = { default: 3, sm: 4, md: 6, lg: 8, xl: 10 }

export function ChampionsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const {
        data: champData,
        isLoading,
        isError,
    } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const items = useMemo(() => {
        if (!champData) return []
        const list = Object.values(champData)
        const sorted = [...list].sort((a: any, b: any) => (a.name ?? '').localeCompare(b.name ?? ''))
        if (!debouncedSearch) return sorted
        return sorted.filter(
            (c: any) =>
                c.name.toLowerCase().includes(debouncedSearch.toLowerCase()) || c.id.toLowerCase().includes(debouncedSearch.toLowerCase()),
        )
    }, [champData, debouncedSearch])

    const filterContent = (
        <input
            type="text"
            placeholder="Search Champion"
            className="flex-1 bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
        />
    )

    return (
        <PageContent title="Champions" subtitle="Full roster of League of Legends" filters={filterContent}>
            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            {items.length > 0 && (
                <VirtualGrid
                    items={items}
                    columns={GRID_COLUMNS}
                    estimateRowSize={140}
                    gap={10}
                    renderItem={(champ: any) => (
                        <Link to={`/champions/${champ.id}`} className="group block">
                            <div className="bg-pb-graymid border border-white/5 p-1.5 flex flex-col items-center gap-1.5 rounded-xl hover:border-brand-500/30 transition-all hover:-translate-y-0.5">
                                <div className="relative aspect-square w-full rounded-lg overflow-hidden">
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={getChampionIcon(champ.image.full)}
                                        className="w-full h-full object-cover transition-all duration-300 grayscale-[30%] group-hover:grayscale-0 group-hover:scale-110"
                                        alt={champ.name}
                                        loading="lazy"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-50 group-hover:opacity-0 transition-opacity" />
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-tight text-center truncate w-full px-0.5 leading-tight">
                                    {champ.name}
                                </span>
                                {champ.tags?.[0] && (
                                    <div className="flex items-center gap-1 text-white/60">
                                        <img
                                            referrerPolicy="no-referrer"
                                            src={classIcon(champ.tags[0])}
                                            className="w-3.5 h-3.5"
                                            alt=""
                                            loading="lazy"
                                        />
                                        <span className="text-[9px] font-medium">{champ.tags[0]}</span>
                                    </div>
                                )}
                            </div>
                        </Link>
                    )}
                />
            )}

            {items.length === 0 && !isLoading && (
                <div className="py-16 text-center bg-pb-graymid rounded-2xl border border-white/5 font-bold text-white/10 text-base">
                    Champion not found
                </div>
            )}
        </PageContent>
    )
}
