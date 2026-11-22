import { useState, useMemo } from 'react'
import { useChampions } from '@/lib/use-ddragon.ts'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'
import { getChampionIcon, classIcon } from '@/lib/ddragon.ts'
import { Loading } from '@/components/loading.tsx'
import { SearchInput } from '@/components/search-input.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { useColumns } from '@/components/use-columns.ts'

const GRID_COLUMNS = { default: 3, sm: 4, md: 6, lg: 8, xl: 10 }

export function ChampionsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const { data: champData, isLoading, isError } = useChampions()
    // The first row is in view on load and one of its squares is the page's largest paint.
    const firstRowLength = useColumns(GRID_COLUMNS)

    const items = useMemo(() => {
        if (!champData) return []
        const list = Object.values(champData)
        const sorted = [...list].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
        if (!debouncedSearch) return sorted
        return sorted.filter(
            (c) =>
                c.name.toLowerCase().includes(debouncedSearch.toLowerCase()) || c.id.toLowerCase().includes(debouncedSearch.toLowerCase()),
        )
    }, [champData, debouncedSearch])

    const filterContent = <SearchInput label="Search champions" placeholder="Search Champion" value={search} onChange={setSearch} />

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
                    renderItem={(champ, index) => (
                        <Link to={`/champions/${champ.id}`} className="group block">
                            <div className="bg-pb-graymid border border-white/5 p-1.5 flex flex-col items-center gap-1.5 rounded-xl hover:border-brand-500/30 transition-all hover:-translate-y-0.5">
                                <div className="relative aspect-square w-full rounded-lg overflow-hidden">
                                    <img
                                        referrerPolicy="no-referrer"
                                        src={getChampionIcon(champ.image.full)}
                                        className="w-full h-full object-cover transition-all duration-300 grayscale-[30%] group-hover:grayscale-0 group-hover:scale-110"
                                        alt={champ.name}
                                        loading={index < firstRowLength ? 'eager' : 'lazy'}
                                        fetchPriority={index < firstRowLength ? 'high' : undefined}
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

            {items.length === 0 && !isLoading && !isError && (
                <div className="py-16 text-center bg-pb-graymid rounded-2xl border border-white/5 font-bold text-white/10 text-base">
                    Champion not found
                </div>
            )}
        </PageContent>
    )
}
