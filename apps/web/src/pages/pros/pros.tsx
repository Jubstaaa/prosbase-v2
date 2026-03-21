import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Card, Button, Spinner, ButtonGroup } from '@heroui/react'
import { useDebounce } from 'use-debounce'
import ReactCountryFlag from 'react-country-flag'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage, getTeamLogo } from '@/lib/utils.ts'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'

// ━━━ MONOREPO CONSTANTS ━━━
const ROLES = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"]

export function ProsPage() {
    const [role, setRole] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 500)

    const filters = useMemo(() => {
        const f: Record<string, any> = {}
        if (role) f.role = role
        if (debouncedSearch) f.search = debouncedSearch
        return f
    }, [role, debouncedSearch])

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['pros', filters],
        queryFn: ({ pageParam = 1 }) => api.players({ 
            ...filters, 
            page: String(pageParam), 
            limit: '27' 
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
        <div className="flex flex-col gap-8 text-foreground">
            <div className="flex items-center justify-between px-2">
                <div className="flex flex-col gap-1 text-left">
                    <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Pro Players</h1>
                    <p className="text-[10px] font-bold text-pb-white/30 uppercase tracking-[0.2em] italic">Official eSports Professional Roster</p>
                </div>
                {meta && (
                    <span className="text-xs font-bold text-pb-white/40 uppercase tracking-widest">
                        {meta.total} PLAYERS
                    </span>
                )}
            </div>

            {/* Filter Bar */}
            <div className="flex flex-col items-start rounded-[24px] bg-pb-graymid overflow-hidden border border-white/[0.02] shadow-2xl">
                <div className="w-full flex flex-wrap p-4 items-center gap-4 bg-white/[0.01]">
                    <ButtonGroup className="bg-pb-graydark p-1 rounded-xl border border-white/5">
                        {ROLES.map((r) => (
                            <Button
                                key={r}
                                isIconOnly
                                className={cn(
                                    "w-10 h-10 min-w-0 bg-transparent rounded-lg transition-all",
                                    role === r ? "bg-brand-500 text-white shadow-lg" : "text-white/30 hover:text-white"
                                )}
                                onPress={() => setRole(role === r ? null : r)}
                            >
                                <RoleIcon role={r} width={16} height={16} />
                            </Button>
                        ))}
                    </ButtonGroup>
                    
                    <div className="bg-pb-graydark rounded-xl border border-white/5 flex items-center px-4 h-12 ml-auto group focus-within:border-brand-500/50 transition-all shadow-inner">
                        <input 
                            type="text" 
                            placeholder="Search professional..." 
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((player: any) => (
                    <Link key={player.slug} to={`/player/${player.slug}`}>
                        <Card className="bg-pb-graymid border border-white/[0.02] overflow-hidden flex flex-row h-[88px] group hover:scale-[1.02] transition-all shadow-xl rounded-2xl">
                            <div className="w-[88px] h-[88px] bg-[#1a1a1a] shrink-0 border-r border-white/5 relative overflow-hidden flex items-center justify-center">
                                <img 
                                    src={getPlayerImage(player.photo)} 
                                    className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500" 
                                    alt={player.rosterName} 
                                />
                            </div>
                            <div className="flex-1 flex flex-col min-w-0">
                                <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.02]">
                                    <div className="flex items-center gap-2 truncate">
                                        {player.nationalities?.[0]?.countryCode && (
                                            <ReactCountryFlag 
                                                countryCode={player.nationalities[0].countryCode} 
                                                svg 
                                                className="opacity-40 group-hover:opacity-100 transition-opacity shrink-0 shadow-sm rounded-[2px]" 
                                            />
                                        )}
                                        <span className="text-sm font-black text-white uppercase tracking-tight italic group-hover:text-brand-500 transition-colors truncate">{player.rosterName}</span>
                                    </div>
                                    <RoleIcon role={player.role} width={16} height={16} className="opacity-40 group-hover:opacity-100 transition-opacity shrink-0" />
                                </div>
                                <div className="flex-1 flex items-center px-4 py-2 gap-2 opacity-40 group-hover:opacity-100 transition-opacity min-w-0">
                                    {player.team?.logo && <img src={getTeamLogo(player.team.logo)} className="w-4 h-4 object-contain shrink-0" alt="" />}
                                    <span className="text-[10px] font-black text-white/80 uppercase tracking-widest truncate">{player.team?.name || 'Free Agent'}</span>
                                </div>
                            </div>
                        </Card>
                    </Link>
                ))}
            </div>

            <div className="flex flex-col items-center gap-6 mt-12 mb-20">
                {(isFetchingNextPage) && (
                    <div className="flex flex-col items-center gap-3">
                        <Spinner color="primary" />
                        <span className="text-[10px] font-black text-white/20 uppercase tracking-widest animate-pulse italic">Loading Professionals...</span>
                    </div>
                )}

                {hasNextPage && !isFetchingNextPage && (
                    <Button
                        onPress={() => fetchNextPage()}
                        className="bg-pb-graymid border border-white/5 text-white font-black uppercase italic tracking-[0.2em] px-16 h-14 rounded-[24px] hover:bg-brand-500 hover:border-brand-500 transition-all shadow-2xl hover:scale-105"
                    >
                        Load More Pros
                    </Button>
                )}
            </div>
        </div>
    )
}
