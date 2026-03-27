import { useState, useMemo } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { api } from '@/lib/api.ts'
import { cn, getPlayerImage, getTeamLogo } from '@/lib/utils.ts'
import { RoleIcon } from '@/components/role-icon.tsx'
import { EmptyState } from '@/components/empty-state.tsx'
import { ErrorMessage } from '@/components/error-message.tsx'
import { PageContent } from '@/components/page-content.tsx'
import { VirtualGrid } from '@/components/virtual-grid.tsx'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll.ts'

const ROLES = ['top', 'jungle', 'mid', 'bot', 'support']
const GRID_COLUMNS = { default: 1, sm: 2, lg: 3 }

export function ProsPage() {
    const [role, setRole] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 700)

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
            limit: '27',
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const meta = lastPage.meta
            return meta.hasNextPage ? meta.page + 1 : undefined
        },
    })

    const players = useMemo(() =>
        data?.pages.flatMap(page => page.data) ?? [],
    [data])

    const { ref } = useInfiniteScroll(fetchNextPage, hasNextPage, isFetchingNextPage)

    if (isError) return <ErrorMessage />

    const filterContent = (
        <>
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
        </>
    )

    return (
        <PageContent
            title="Pros"
            subtitle="Professional League of Legends players"
            filters={filterContent}
        >
            {isLoading && players.length === 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                        <div key={i} className="h-[88px] bg-pb-graymid rounded-xl animate-pulse" />
                    ))}
                </div>
            )}

            {players.length > 0 && (
                <VirtualGrid
                    items={players}
                    columns={GRID_COLUMNS}
                    estimateRowSize={100}
                    gap={12}
                    renderItem={(player: any) => (
                        <Link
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
                    )}
                />
            )}

            {players.length === 0 && !isLoading && (
                <EmptyState message="No players found" icon="pros" />
            )}

            {isFetchingNextPage && (
                <div className="flex justify-center py-4">
                    <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                </div>
            )}
            <div ref={ref} className="h-1" />
        </PageContent>
    )
}
