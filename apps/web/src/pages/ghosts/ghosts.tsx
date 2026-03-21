import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Spinner, Button } from '@heroui/react'
import { get, map } from 'lodash-es'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'
import { cn, formatRank, winRate, getRankImage } from '@/lib/utils.ts'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { SUMMONER_REGIONS } from '@prosbase/types'

export function GhostsPage() {
    const [search, setSearch] = useState('')
    const [region, setRegion] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const regions = SUMMONER_REGIONS

    const filters = useMemo(() => {
        const f: Record<string, any> = {}
        if (debouncedSearch) f.search = debouncedSearch
        if (region) f.region = region
        return f
    }, [debouncedSearch, region])

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['ghosts', filters],
        queryFn: ({ pageParam = 1 }) => api.ghosts({ 
            ...filters, 
            page: String(pageParam), 
            limit: '12' 
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage.meta
            return meta.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const items = useMemo(() => 
        data?.pages.flatMap(page => page.data) ?? [], 
    [data])

    const meta = data?.pages[data.pages.length - 1]?.meta

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between px-2">
                <div className="flex flex-col gap-1 text-left">
                    <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter text-shadow-lg">Ghost Players</h1>
                    <p className="text-[10px] font-bold text-pb-white/30 uppercase tracking-[0.2em] italic">Unidentified High ELO Summoners</p>
                </div>
                {meta && (
                    <span className="text-xs font-bold text-pb-white/40 uppercase tracking-widest leading-none">
                        {meta.total} DISCOVERED
                    </span>
                )}
            </div>

            {/* Filter Bar - Replicated from old project */}
            <div className="flex flex-col items-start rounded-[24px] bg-pb-graymid overflow-hidden border border-white/[0.02] shadow-2xl">
                <div className="w-full flex flex-wrap p-4 items-center gap-4 bg-white/[0.01]">
                    {/* Region Select */}
                    <select
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        className="bg-pb-graydark border border-white/5 rounded-xl px-4 py-2.5 text-xs font-black text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer min-w-[140px] uppercase italic shadow-inner"
                    >
                        <option value="">All Regions</option>
                        {map(regions, (r: any) => (
                            <option key={r.code} value={r.code} className="bg-pb-graymid">{r.name}</option>
                        ))}
                    </select>

                    <div className="bg-pb-graydark rounded-xl border border-white/5 flex items-center px-4 h-12 ml-auto group focus-within:border-brand-500/50 transition-all shadow-inner">
                        <input 
                            type="text" 
                            placeholder="Search summoner..." 
                            className="bg-transparent border-none outline-none text-xs font-black text-white placeholder-white/20 uppercase italic w-48"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <Icon type="search" className="w-4 h-4 text-white/20 group-focus-within:text-brand-500 transition-colors" />
                    </div>
                </div>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {items.map((ghost: any) => (
                    <GhostCard key={ghost.id} ghost={ghost} />
                ))}

                {items.length === 0 && !isLoading && (
                    <div className="col-span-full bg-pb-graymid rounded-[32px] p-20 text-center border border-white/[0.02]">
                        <span className="text-pb-white/10 font-bold uppercase italic tracking-[0.3em] text-xl leading-none">No ghost players discovered</span>
                    </div>
                )}
            </div>

            <div className="flex flex-col items-center gap-6 mt-8 mb-20">
                {(isFetchingNextPage) && (
                    <div className="flex flex-col items-center gap-3">
                        <Spinner color="primary" />
                        <span className="text-[10px] font-black text-white/20 uppercase tracking-widest animate-pulse">Scanning High ELO...</span>
                    </div>
                )}

                {hasNextPage && !isFetchingNextPage && (
                    <Button
                        onPress={() => fetchNextPage()}
                        className="bg-pb-graymid border border-white/5 text-white text-xs font-black uppercase italic tracking-[0.2em] px-12 h-12 rounded-xl hover:bg-brand-500 hover:border-brand-500 transition-all shadow-xl"
                    >
                        Load More
                    </Button>
                )}
            </div>
        </div>
    )
}

function GhostCard({ ghost }: { ghost: any }) {
    const wins = ghost.wins || 0
    const losses = ghost.losses || 0
    const wr = winRate(wins, losses)
    const rankImage = getRankImage(ghost.rank)

    return (
        <div className="relative px-4 py-3 flex flex-col justify-center items-start bg-pb-graymid rounded-xl overflow-hidden border border-white/[0.02] group hover:border-brand-500/20 transition-all">
            <div className="absolute right-0 top-[4px] z-10 pointer-events-none opacity-40">
                <Icon type="ghost" width="159" height="159" className="w-40 h-40" />
            </div>

            <div className="flex gap-4 py-1 border-b border-pb-graylight z-20 justify-between w-full">
                <div className="flex gap-4 justify-start items-center">
                    <img src={rankImage} className="w-12 h-12 object-contain drop-shadow-lg" alt={ghost.rank} />
                    <div className="flex flex-col justify-center items-start">
                        <div className="text-pb-white text-sm font-bold tracking-tight italic">
                            {ghost.gameName}<span className="text-white/30 ml-0.5 font-bold">#{ghost.tagLine}</span>
                        </div>
                        <div className="opacity-60 text-pb-white text-[11px] font-black uppercase italic tracking-widest">
                            {formatRank(ghost.rank)}
                        </div>
                    </div>
                </div>
                <div className="bg-brand-500/10 h-fit px-2 py-0.5 rounded text-brand-500 text-[10px] font-black uppercase italic border border-brand-500/20 shadow-sm">
                    {ghost.region?.code?.toUpperCase()}
                </div>
            </div>

            <div className="flex pl-1 pt-3 pb-1 justify-between w-full items-center z-20">
                <div className="flex gap-4 w-full">
                    <div className="flex flex-col gap-1 w-1/3 border-r border-pb-graylight p-0">
                        <div className="opacity-30 text-pb-white text-[9px] font-black uppercase tracking-widest">ELO</div>
                        <div className="text-pb-white text-xs font-black italic tracking-tighter">{ghost.leaguePoints} LP</div>
                    </div>
                    <div className="flex flex-col gap-1 w-1/3 border-r border-pb-graylight p-0">
                        <div className="opacity-30 text-neutral-50 text-[9px] font-black uppercase tracking-widest">W/L</div>
                        <div className="text-neutral-50 text-xs font-black italic tracking-tighter">{wins}/{losses}</div>
                    </div>
                    <div className="flex flex-col gap-1 w-1/3">
                        <div className="opacity-30 text-neutral-50 text-[9px] font-black uppercase tracking-widest">WR</div>
                        <div className={cn("text-xs font-black italic tracking-tighter", parseInt(wr) >= 50 ? "text-pb-green" : "text-pb-red")}>{wr}</div>
                    </div>
                </div>

                <Link
                    to={`/create-profile?ghost_name=${encodeURIComponent(ghost.gameName + "#" + ghost.tagLine)}`}
                    className="flex px-3 w-14 h-7 bg-brand-500 hover:bg-brand-600 rounded-lg justify-center items-center z-20 transition-all shadow-lg hover:scale-105 active:scale-95"
                >
                    <Icon type="plus" width="10" height="10" className="w-2.5 h-2.5 fill-white" />
                </Link>
            </div>
        </div>
    )
}
