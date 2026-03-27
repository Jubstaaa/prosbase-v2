import { useState, useMemo, useCallback } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage, getRankImage, getTeamLogo } from '@/lib/utils.ts'
import { Flag } from '@/components/flag.tsx'
import { RoleIcon } from '@/components/role-icon.tsx'
import { Icon } from '@/components/icons.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll.ts'
import { SUMMONER_REGIONS } from '@prosbase/types'

const ROLES = ['top', 'jungle', 'mid', 'bot', 'support']

export function LeaderboardPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)
    const [selectedRegions, setSelectedRegions] = useState<string[]>([])
    const [role, setRole] = useState<string | null>(null)

    const handleRegionToggle = useCallback((code: string) => {
        setSelectedRegions(prev =>
            prev.includes(code) ? prev.filter(r => r !== code) : [...prev, code]
        )
    }, [])

    const filters = useMemo(() => {
        const f: Record<string, any> = {}
        if (debouncedSearch) f.search = debouncedSearch
        if (selectedRegions.length > 0) f.region = selectedRegions[selectedRegions.length - 1]
        if (role) f.role = role
        return f
    }, [debouncedSearch, selectedRegions, role])

    const {
        data,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isError,
    } = useInfiniteQuery({
        queryKey: ['leaderboard', filters],
        queryFn: ({ pageParam = 1 }) => api.leaderboard({
            ...filters,
            page: String(pageParam),
            limit: '50',
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage?.meta
            return meta?.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const items = useMemo(() =>
        data?.pages.flatMap(page => page.data) ?? [],
    [data])

    const { ref } = useInfiniteScroll(fetchNextPage, hasNextPage, isFetchingNextPage)

    if (isError) return <ErrorMessage />

    const regionBar = (
        <div className="w-full flex flex-col gap-2.5">
            <div className="w-full hidden lg:flex px-1 py-1 justify-between items-center rounded-xl bg-pb-graydark">
                <button
                    onClick={() => setSelectedRegions([])}
                    className={cn(
                        'flex flex-col items-center gap-1 text-[10px] font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                        selectedRegions.length === 0 && 'text-brand-500 !opacity-100'
                    )}
                >
                    <Icon type="leagues" className="h-5 w-5" />
                    ALL
                </button>
                {SUMMONER_REGIONS.map((r: any) => (
                    <button
                        key={r.code}
                        onClick={() => handleRegionToggle(r.code)}
                        className={cn(
                            'flex flex-col items-center gap-1 text-[10px] font-bold text-white/50 hover:text-brand-500 transition-all px-2 py-1',
                            selectedRegions.includes(r.code) && 'text-brand-500 !opacity-100'
                        )}
                    >
                        <span className="text-sm font-bold leading-5">{r.code.substring(0, 2)}</span>
                        {r.code}
                    </button>
                ))}
            </div>
            <div className="flex items-center gap-2.5">
                <input
                    type="text"
                    placeholder="Search Player"
                    className="flex-1 bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
                <div className="flex rounded-xl overflow-hidden border border-white/5">
                    {ROLES.map((r) => (
                        <button
                            key={r}
                            onClick={() => setRole(role === r ? null : r)}
                            className={cn(
                                'w-10 h-10 flex items-center justify-center opacity-60 transition-all',
                                role === r ? 'bg-brand-500 opacity-100' : 'bg-pb-graydark hover:bg-pb-grayhover'
                            )}
                        >
                            <RoleIcon role={r} className="h-4 w-4" />
                        </button>
                    ))}
                </div>
            </div>
        </div>
    )

    return (
        <PageContent
            title="Leaderboard"
            subtitle="Top ranked professional players across all regions"
            filters={regionBar}
        >
            <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
                <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">Rank</div>
                    <div className="flex-1 min-w-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">Player</div>
                    <div className="w-[80px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">Region</div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">Rating</div>
                    <div className="w-[150px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">WR</div>
                    <div className="w-[60px] shrink-0 font-extrabold uppercase h-10 px-4 flex items-center text-[11px] text-white/60">Team</div>
                </div>

                {isLoading && items.length === 0 && (
                    <div className="flex justify-center py-10">
                        <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                )}

                {items.length > 0 && (
                    <VirtualList
                        items={items}
                        estimateSize={52}
                        renderItem={(row: any, i: number) => (
                            <div className={cn(
                                'flex items-center min-h-[52px] transition-colors hover:bg-white/[0.02]',
                                i % 2 !== 0 && 'bg-white/[0.02]'
                            )}>
                                <div className="w-[60px] shrink-0 px-4">
                                    <span className="flex items-center justify-center text-sm font-bold text-white/70 tabular-nums">{i + 1}</span>
                                </div>
                                <div className="flex-1 min-w-0 px-4 py-1.5">
                                    <PlayerColumn player={row.player} />
                                </div>
                                <div className="w-[80px] shrink-0 hidden lg:flex px-4">
                                    <span className="text-xs font-bold text-white/60">{row.region?.code}</span>
                                </div>
                                <div className="w-[150px] shrink-0 hidden lg:flex px-4">
                                    <RatingColumn summoner={row} />
                                </div>
                                <div className="w-[150px] shrink-0 hidden lg:flex px-4">
                                    <WRColumn summoner={row} />
                                </div>
                                <div className="w-[60px] shrink-0 hidden lg:flex px-4">
                                    <TeamColumn team={row.player?.team} />
                                </div>
                            </div>
                        )}
                    />
                )}

                {items.length === 0 && !isLoading && (
                    <EmptyState message="No players found" icon="leaderboard" />
                )}

                {isFetchingNextPage && (
                    <div className="flex justify-center py-4">
                        <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
                <div ref={ref} className="h-1" />
            </div>
        </PageContent>
    )
}

function PlayerColumn({ player }: { player: any }) {
    if (!player) return null

    const flagCode = player.nationalities?.[0]?.code

    return (
        <Link to={`/player/${player.slug}`} className="flex items-center gap-2.5 min-w-0">
            <Flag code={flagCode} className="!w-6 !h-4 object-cover rounded flex-shrink-0" />
            <div className="w-9 h-9 relative flex-shrink-0">
                <img referrerPolicy="no-referrer"
                    className="w-9 h-9 object-cover object-top rounded-lg bg-[#151515]"
                    src={getPlayerImage(player.photo)}
                    alt={player.rosterName}
                />
                {player.role && (
                    <RoleIcon
                        role={player.role.toLowerCase()}
                        className="absolute flex items-center justify-center w-3.5 h-3.5 -bottom-0.5 -right-0.5 bg-pb-graymid rounded-sm"
                    />
                )}
            </div>
            <span className="text-sm font-bold truncate">{player.rosterName}</span>
        </Link>
    )
}

function RatingColumn({ summoner }: { summoner: any }) {
    if (!summoner) return null

    return (
        <div className="flex items-center gap-2">
            <img referrerPolicy="no-referrer" className="object-cover w-7 h-7 flex-shrink-0" src={getRankImage(summoner.rank)} alt="" />
            <div className="flex items-center gap-1 text-[13px] font-bold whitespace-nowrap">
                <span className="text-[#65e2f3]">{summoner.rank?.substring(0, 2)}</span>
                <span className="tabular-nums">{summoner.leaguePoints} LP</span>
            </div>
        </div>
    )
}

function WRColumn({ summoner }: { summoner: any }) {
    if (!summoner) return null

    const wins = summoner.wins || 0
    const losses = summoner.losses || 0
    const total = wins + losses
    const wr = total > 0 ? (wins / total) * 100 : 0

    return (
        <div className="flex items-center gap-3 w-full">
            <div className="flex flex-col items-center gap-0.5 leading-none shrink-0">
                <span className="text-xs font-bold tabular-nums">{total > 0 ? wr.toFixed(1) + '%' : '0%'}</span>
                <span className="text-[10px] font-medium text-white/40 tabular-nums">{total} G</span>
            </div>
            <div className="hidden lg:flex flex-col gap-0.5 flex-1 min-w-0">
                <div className="w-full h-3.5 bg-pb-graydark rounded-sm overflow-hidden">
                    <div className="h-full bg-[#A7F205] rounded-sm transition-all" style={{ width: `${wr}%` }} />
                </div>
                <span className="text-[10px] font-medium text-white/40 tabular-nums">{wins}W {losses}L</span>
            </div>
        </div>
    )
}

function TeamColumn({ team }: { team: any }) {
    if (!team) return null

    return (
        <Link to={`/teams/${team.slug}`} title={team.name} className="flex-shrink-0">
            {team.logo && <img referrerPolicy="no-referrer" className="object-contain w-8 h-8" src={getTeamLogo(team.logo)} alt={team.name} />}
        </Link>
    )
}
