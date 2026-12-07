import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { ErrorMessage } from '@/components/ui/error-message.tsx'
import { Loading } from '@/components/ui/loading.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { VirtualGrid } from '@/components/ui/virtual-grid.tsx'
import { useColumns } from '@/hooks/use-columns.ts'
import { classIcon } from '@/lib/lol/ddragon.ts'
import { useDdragon } from '@/lib/lol/use-ddragon.ts'
import { useChampions } from '@/lib/lol/use-ddragon.ts'

const GRID_COLUMNS = { default: 3, lg: 8, md: 6, sm: 4, xl: 10 }

export function ChampionsPage() {
    const ddragon = useDdragon()
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const { data: champData, isError, isLoading } = useChampions()

    const firstRowLength = useColumns(GRID_COLUMNS)

    const items = useMemo(() => {
        if (!champData) return []
        const list = Object.values(champData)
        const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name))
        if (!debouncedSearch) return sorted
        return sorted.filter(
            c =>
                c.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
                c.id.toLowerCase().includes(debouncedSearch.toLowerCase())
        )
    }, [champData, debouncedSearch])

    const filterContent = (
        <SearchInput
            label="Search champions"
            onChange={setSearch}
            placeholder="Search Champion"
            value={search}
        />
    )

    return (
        <PageContent
            filters={filterContent}
            subtitle="Full roster of League of Legends"
            title="Champions">
            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            {items.length > 0 && (
                <VirtualGrid
                    columns={GRID_COLUMNS}
                    estimateRowSize={140}
                    gap={10}
                    items={items}
                    renderItem={(champ, index) => (
                        <Link
                            className="group block"
                            to={`/champions/${champ.id}`}>
                            <div className="bg-pb-graymid border border-white/5 p-1.5 flex flex-col items-center gap-1.5 rounded-xl hover:border-brand-500/30 transition-all hover:-translate-y-0.5">
                                <div className="relative aspect-square w-full rounded-lg overflow-hidden">
                                    <img
                                        alt={champ.name}
                                        className="w-full h-full object-cover transition-all duration-300 grayscale-[30%] group-hover:grayscale-0 group-hover:scale-110"
                                        fetchPriority={
                                            index < firstRowLength
                                                ? 'high'
                                                : undefined
                                        }
                                        loading={
                                            index < firstRowLength
                                                ? 'eager'
                                                : 'lazy'
                                        }
                                        referrerPolicy="no-referrer"
                                        src={ddragon.champion(champ.image.full)}
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-50 group-hover:opacity-0 transition-opacity" />
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-tight text-center truncate w-full px-0.5 leading-tight">
                                    {champ.name}
                                </span>
                                {champ.tags[0] && (
                                    <div className="flex items-center gap-1 text-white/60">
                                        <img
                                            alt=""
                                            className="w-3.5 h-3.5"
                                            loading="lazy"
                                            referrerPolicy="no-referrer"
                                            src={classIcon(champ.tags[0])}
                                        />
                                        <span className="text-[9px] font-medium">
                                            {champ.tags[0]}
                                        </span>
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
