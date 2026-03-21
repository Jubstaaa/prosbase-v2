import { useState, useCallback, useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button, ButtonGroup, Spinner, Tooltip } from '@heroui/react'
import { map, get, filter, sortBy } from 'lodash-es'
import { api } from '@/lib/api.ts'
import { fetchChampions } from '@/lib/ddragon.ts'
import { cn, timeAgo, roleLabel, formatNumber } from '@/lib/utils.ts'
import { ChampionIcon } from '@/components/champion-icon.tsx'
import { Loading } from '@/components/loading.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { Icon } from '@/components/icons.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Flag } from '@/components/flag.tsx'

export function ProbuildsPage() {
    const [filters, setFilters] = useState<Record<string, any>>({})

    const { data: champData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const champions = useMemo(
        () => sortBy(Object.values(champData ?? {}), 'name'),
        [champData],
    )

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['probuilds', filters],
        queryFn: ({ pageParam = 1 }) => api.probuilds({ 
            ...filters, 
            page: String(pageParam), 
            limit: '20' 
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

    const handleFilterChange = useCallback((key: string, value: any) => {
        setFilters((prev) => {
            const next = { ...prev }
            if (value === undefined || value === '' || value === null) delete next[key]
            else next[key] = value
            return next
        })
    }, [])

    const roles = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"]

    return (
        <div className="flex flex-col gap-8">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-black italic text-white uppercase tracking-tighter">Probuilds</h1>
                {meta && (
                    <span className="text-xs font-bold text-pb-white/40 uppercase tracking-widest">
                        {meta.total} MATCHES
                    </span>
                )}
            </div>

            {/* Original Filter Bar Replicated */}
            <div className="flex flex-col items-start rounded-[24px] bg-pb-graymid overflow-hidden border border-white/[0.02] shadow-2xl">
                <div className="w-full flex flex-wrap p-4 items-center gap-4 bg-white/[0.01]">
                    {/* Champion Select */}
                    <select
                        value={filters.champion ?? ''}
                        onChange={(e) => handleFilterChange('champion', e.target.value)}
                        className="bg-pb-graydark border border-white/5 rounded-xl px-4 py-2.5 text-xs font-black text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer min-w-[160px] uppercase italic"
                    >
                        <option value="">All Champions</option>
                        {map(champions, (c) => (
                            <option key={c.key} value={c.key} className="bg-pb-graymid">{c.name}</option>
                        ))}
                    </select>

                    {/* Role Filter */}
                    <ButtonGroup className="bg-pb-graydark p-1 rounded-xl border border-white/5">
                        {roles.map((role) => (
                            <Button
                                key={role}
                                isIconOnly
                                className={cn(
                                    "w-10 h-10 min-w-0 bg-transparent rounded-lg transition-all",
                                    filters.role === role ? "bg-brand-500 text-white shadow-lg" : "text-white/30 hover:text-white"
                                )}
                                onPress={() => handleFilterChange('role', filters.role === role ? null : role)}
                            >
                                <RoleIcon role={role} width={16} height={16} />
                            </Button>
                        ))}
                    </ButtonGroup>

                    {/* Region Select */}
                    <select
                        value={filters.region ?? ''}
                        onChange={(e) => handleFilterChange('region', e.target.value)}
                        className="bg-pb-graydark border border-white/5 rounded-xl px-4 py-2.5 text-xs font-black text-white outline-none focus:border-brand-500/50 transition-colors cursor-pointer min-w-[140px] uppercase italic ml-auto"
                    >
                        <option value="">All Regions</option>
                        {map(['euw1', 'kr', 'na1', 'eun1', 'br1', 'la1', 'la2', 'oc1', 'tr1', 'ru', 'jp1', 'sg2', 'tw2', 'vn2'], (r) => (
                            <option key={r} value={r}>{r.toUpperCase()}</option>
                        ))}
                    </select>
                </div>
            </div>

            {isLoading && <Loading />}
            {isError && <ErrorMessage />}

            <div className="flex flex-col gap-4">
                {items.map((build: any) => (
                    <ProbuildItemCard key={`${build.matchId}-${build.matchInfoId}`} build={build} />
                ))}

                {items.length === 0 && !isLoading && (
                    <div className="bg-pb-graymid rounded-[32px] p-20 text-center border border-white/[0.02] shadow-2xl">
                        <span className="text-pb-white/10 font-black uppercase italic tracking-[0.3em] text-2xl">No builds found</span>
                    </div>
                )}
            </div>

            <div className="flex flex-col items-center gap-6 mt-8">
                {(isLoading || isFetchingNextPage) && (
                    <div className="flex flex-col items-center gap-3">
                        <Spinner color="primary" />
                        <span className="text-[10px] font-black text-white/20 uppercase tracking-widest animate-pulse italic">Fetching Matches...</span>
                    </div>
                )}

                {hasNextPage && !isFetchingNextPage && (
                    <Button
                        onPress={() => fetchNextPage()}
                        className="bg-pb-graymid border border-white/5 text-white font-black uppercase italic tracking-[0.2em] px-16 h-14 rounded-[24px] hover:bg-brand-500 hover:border-brand-500 transition-all shadow-2xl hover:scale-105"
                    >
                        Load More Matches
                    </Button>
                )}
            </div>
        </div>
    )
}

function ProbuildItemCard({ build }: { build: any }) {
    const [isExpanded, setIsExpanded] = useState(false)
    const [section, setSection] = useState<'build' | 'summary'>('build')

    return (
        <div className="flex flex-col gap-2 w-full group">
            {/* Main Item Container */}
            <div className="bg-pb-graymid rounded-[32px] p-3 flex flex-col gap-3 border border-white/[0.02] group-hover:border-white/10 transition-all shadow-xl relative overflow-hidden">
                {/* Item Top Bar */}
                <div className="bg-[#212121] rounded-2xl h-10 px-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <RoleIcon role={build.role} className="w-4 h-4 opacity-70" />
                            <span className="text-[10px] font-black text-white/40 uppercase tracking-widest italic">{roleLabel(build.role)}</span>
                        </div>
                        <div className="w-[1px] h-4 bg-white/5" />
                        <div className="bg-pb-graymid px-3 py-1 rounded-lg text-[10px] font-black text-white/60 uppercase tracking-tighter border border-white/5 shadow-inner">
                            {build.region?.toUpperCase()}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-bold text-white/30 uppercase italic">
                            <Icon type="clock" className="w-3.5 h-3.5" />
                            {timeAgo(build.gameStartTime)} AGO
                        </div>
                    </div>
                    <button 
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="flex items-center gap-2 text-[10px] font-black text-white/40 hover:text-brand-500 transition-colors uppercase tracking-[0.2em] italic"
                    >
                        {isExpanded ? 'Hide' : 'Show'} Details
                        <Icon 
                            type="arrow-bottom" 
                            className={cn("w-4 h-4 transition-transform duration-500", isExpanded && "rotate-180")} 
                        />
                    </button>
                </div>

                {/* Player Rows */}
                <div className="flex flex-col gap-2">
                    <ProPlayerRow player={build.player} stats={build.stats} build={build} isWinner={build.win} />
                    {/* Enemy row placeholder */}
                    <div className="bg-black/10 border border-white/[0.02] rounded-[24px] p-3 flex items-center justify-between opacity-30 grayscale hover:grayscale-0 hover:opacity-100 transition-all">
                        <div className="flex items-center gap-4">
                            <div className="w-1.5 h-10 rounded-full bg-pb-red" />
                            <ChampionIcon championId={build.enemyChampionId} size="lg" />
                            <div className="flex flex-col">
                                <span className="text-xs font-black text-white/50 italic uppercase tracking-tighter">Opponent Player</span>
                                <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest">Master+ Summoner</span>
                            </div>
                        </div>
                        <div className="text-[10px] font-black text-white/10 uppercase tracking-[0.5em] italic">VS</div>
                    </div>
                </div>
            </div>

            {/* Expanded Details */}
            {isExpanded && (
                <div className="bg-pb-graymid rounded-[32px] p-6 flex flex-col gap-6 border border-white/[0.02] mt-1 shadow-2xl animate-appearance-in">
                    <ButtonGroup fullWidth className="bg-[#212121] p-1.5 rounded-[20px]">
                        <Button 
                            onPress={() => setSection('build')}
                            className={cn("font-black text-[10px] uppercase tracking-widest rounded-xl h-11", section === 'build' ? "bg-brand-500 text-white shadow-xl" : "bg-transparent text-white/30")}
                        >
                            Build Path
                        </Button>
                        <Button 
                            onPress={() => setSection('summary')}
                            className={cn("font-black text-[10px] uppercase tracking-widest rounded-xl h-11", section === 'summary' ? "bg-brand-500 text-white shadow-xl" : "bg-transparent text-white/30")}
                        >
                            Game Summary
                        </Button>
                    </ButtonGroup>

                    <div className="min-h-[150px]">
                        {section === 'build' ? (
                            <ProbuildDetailSection build={build} />
                        ) : (
                            <div className="p-12 text-center flex flex-col items-center gap-4 opacity-20">
                                <Icon type="leaderboard" className="w-12 h-12" />
                                <span className="text-[10px] font-black text-white uppercase tracking-[0.4em] italic">Analytics arriving soon...</span>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

function ProPlayerRow({ player, stats, build, isWinner }: { player: any, stats: any, build: any, isWinner: boolean }) {
    const totalMinions = (stats?.cs || 0) + (stats?.jungleMinions || 0)

    return (
        <div className="bg-white/[0.01] border border-white/[0.05] rounded-[24px] p-3 flex items-center gap-4 transition-all hover:bg-white/[0.03]">
            {/* Win/Loss Indicator */}
            <div className={cn("w-2 self-stretch rounded-full", isWinner ? "bg-pb-green shadow-[0_0_15px_rgba(77,154,16,0.4)]" : "bg-pb-red shadow-[0_0_15px_rgba(205,62,62,0.4)]")} />
            
            <div className="flex-1 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Player & Champ */}
                <div className="flex items-center gap-4 min-w-0">
                    <div className="relative shrink-0 group">
                        <ChampionIcon championId={build.championId} size="xl" />
                        <div className="absolute -bottom-1 -right-1 bg-[#1a1a1a] border border-white/10 rounded-md w-6 h-6 flex items-center justify-center text-[11px] font-black text-white shadow-lg">
                            {build.champLevel}
                        </div>
                    </div>
                    
                    <div className="flex flex-col min-w-0">
                        <Link to={`/player/${player?.slug}`} className="flex items-center gap-2 group/name">
                            <Flag code={player?.nationalities?.[0]?.code} className="w-6 h-4 rounded-sm shadow-sm" />
                            <span className="text-base font-black text-white group-hover/name:text-brand-500 transition-all truncate uppercase tracking-tight italic">
                                {player?.name || 'Unknown'}
                            </span>
                        </Link>
                        {player?.team && (
                            <div className="flex items-center gap-2 opacity-40 mt-0.5">
                                {player.team.logo && <img src={player.team.logo} className="w-4 h-4 object-contain" alt="" />}
                                <span className="text-[10px] font-black text-white uppercase tracking-widest">{player.team.name}</span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Stats Section */}
                <div className="flex items-center gap-6">
                    {/* KDA & Damage */}
                    <div className="flex items-center gap-6 bg-[#1a1a1a] px-5 py-2.5 rounded-2xl border border-white/5 shadow-inner">
                        <div className="flex flex-col items-center">
                            <span className="text-[8px] font-black text-white/20 uppercase tracking-[0.2em] mb-1">K / D / A</span>
                            <div className="text-sm font-black text-white flex items-center tabular-nums italic">
                                {stats?.kills} <span className="mx-1 text-pb-red">/</span> {stats?.deaths} <span className="mx-1 text-pb-red">/</span> {stats?.assists}
                            </div>
                        </div>
                        <div className="w-[1px] h-6 bg-white/5" />
                        <div className="flex flex-col items-center text-center min-w-[60px]">
                            <span className="text-[8px] font-black text-white/20 uppercase tracking-[0.2em] mb-1">CS (MIN)</span>
                            <span className="text-sm font-black text-white tabular-nums italic">{totalMinions}</span>
                        </div>
                        <div className="w-[1px] h-6 bg-white/5" />
                        <div className="flex flex-col items-center">
                            <span className="text-[8px] font-black text-white/20 uppercase tracking-[0.2em] mb-1">Damage</span>
                            <div className="bg-pb-red/10 px-3 py-0.5 rounded-md text-[11px] font-black text-pb-red border border-pb-red/20 italic">
                                {formatNumber(stats?.totalDamageToChampions || 0)}
                            </div>
                        </div>
                    </div>

                    {/* Items & Runes */}
                    <div className="flex items-center gap-3">
                        {/* Runes Placeholder */}
                        <div className="flex items-center gap-1.5 bg-[#1a1a1a] p-1.5 rounded-2xl border border-white/5 h-11">
                            <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 shadow-lg" />
                            <div className="w-6 h-6 rounded-full bg-white/5 border border-white/10 opacity-50" />
                        </div>
                        {/* Items Placeholder */}
                        <div className="flex items-center gap-1 bg-[#1a1a1a] p-1.5 rounded-2xl border border-white/5 h-11">
                            {Array.from({ length: 7 }).map((_, i) => (
                                <div key={i} className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 shadow-lg transition-transform hover:scale-110 cursor-help" />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

function ProbuildDetailSection({ build }: { build: any }) {
    return (
        <div className="flex flex-col gap-10">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                <div>
                    <h4 className="text-[11px] font-black text-white/20 uppercase tracking-[0.3em] mb-5 italic flex items-center gap-2">
                        <div className="w-4 h-[1px] bg-brand-500" />
                        Ability Upgrade Path
                    </h4>
                    {/* Simplified Skill Order */}
                    <div className="flex gap-1.5 flex-wrap">
                        {['Q', 'W', 'E', 'Q', 'Q', 'R', 'Q', 'W', 'Q', 'W', 'R', 'W', 'W', 'E', 'E', 'R', 'E', 'E'].map((s, i) => (
                            <div key={i} className="w-7 h-7 bg-pb-graydark border border-white/5 rounded-lg flex items-center justify-center text-[11px] font-black text-brand-500 italic shadow-xl">
                                {s}
                            </div>
                        ))}
                    </div>
                </div>
                <div>
                    <h4 className="text-[11px] font-black text-white/20 uppercase tracking-[0.3em] mb-5 italic flex items-center gap-2">
                        <div className="w-4 h-[1px] bg-brand-500" />
                        Main Rune Keystone
                    </h4>
                    <div className="flex gap-3">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <div key={i} className="w-12 h-12 rounded-full bg-pb-graydark border border-brand-500/20 flex items-center justify-center shadow-[0_0_20px_rgba(173,92,255,0.1)] transition-all hover:border-brand-500/50 cursor-pointer group">
                                <div className="w-8 h-8 rounded-full bg-white/5 group-hover:scale-110 transition-transform" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}
