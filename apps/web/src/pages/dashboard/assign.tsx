import { useState, useCallback, useEffect, useMemo } from 'react'
import { debounce } from 'lodash-es'
import { Button, Input } from '@heroui/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { Check } from 'lucide-react'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { RatingCell } from '@/components/rating-cell.tsx'
import { getPlayerImage } from '@/lib/utils.ts'
import { DashboardModal, DashboardSection } from '@/components/dashboard-ui.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll.ts'

interface Summoner {
    id: string
    gameName: string
    tagLine: string
    region: string
    rank: string | null
    leaguePoints: number
    player: { id: number; rosterName: string; photo: string } | null
}

interface Player {
    id: number
    rosterName: string
    photo: string | null
    slug: string
    team: { name: string; logo: string } | null
}

export function DashboardAssignPage() {
    const [showUnassigned, setShowUnassigned] = useState(false)
    const [searchSummoner, setSearchSummoner] = useState('')
    const [debouncedSearchSummoner] = useDebounce(searchSummoner, 350)

    const [selectedSummoner, setSelectedSummoner] = useState<Summoner | null>(null)
    const [playerSearch, setPlayerSearch] = useState('')
    const [playerResults, setPlayerResults] = useState<Player[]>([])
    const [isSearchingPlayers, setIsSearchingPlayers] = useState(false)

    const {
        data,
        isLoading,
        refetch,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
    } = useInfiniteQuery({
        queryKey: ['dashboard-summoners', debouncedSearchSummoner, showUnassigned],
        queryFn: ({ pageParam = 1 }) => adminApi.getSummoners({
            page: Number(pageParam),
            limit: 20,
            unassigned: showUnassigned,
            search: debouncedSearchSummoner || undefined,
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const pagination = lastPage?.pagination
            if (!pagination) return undefined
            return pagination.page < pagination.totalPages ? pagination.page + 1 : undefined
        },
    })

    const summoners: Summoner[] = useMemo(
        () => data?.pages.flatMap((page) => page.data ?? []) ?? [],
        [data],
    )
    const total = data?.pages[0]?.pagination?.total ?? 0
    const { ref } = useInfiniteScroll(() => fetchNextPage(), hasNextPage, isFetchingNextPage)

    const debouncedPlayerSearch = useMemo(
        () => debounce(async (search: string) => {
            if (!search || search.length < 2) {
                setPlayerResults([])
                return
            }

            setIsSearchingPlayers(true)
            try {
                const results = await adminApi.searchPlayers(search)
                setPlayerResults(results)
            } catch {
                setPlayerResults([])
            } finally {
                setIsSearchingPlayers(false)
            }
        }, 300),
        [],
    )

    useEffect(() => {
        debouncedPlayerSearch(playerSearch)
    }, [playerSearch, debouncedPlayerSearch])

    useEffect(() => {
        return () => {
            debouncedPlayerSearch.cancel()
        }
    }, [debouncedPlayerSearch])

    const handleAssign = useCallback(async (player: Player) => {
        if (!selectedSummoner) return
        try {
            await adminApi.assignPlayer(selectedSummoner.id, player.id)
            setSelectedSummoner(null)
            setPlayerSearch('')
            setPlayerResults([])
            await refetch()
        } catch {
            // silently fail — admin UI
        }
    }, [selectedSummoner, refetch])

    const handleUnassign = useCallback(async (summoner: Summoner) => {
        try {
            await adminApi.assignPlayer(summoner.id, null)
            await refetch()
        } catch {
            // silently fail — admin UI
        }
    }, [refetch])

    const closeModal = useCallback(() => {
        setSelectedSummoner(null)
        setPlayerSearch('')
        setPlayerResults([])
    }, [])

    return (
        <PageContent title="Assign Players" subtitle="Match summoners with existing players">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <Input
                            placeholder="Search summoner..."
                            className="md:w-72"
                            classNames={{
                                inputWrapper: 'h-10 rounded-xl border border-white/5 bg-pb-graydark shadow-none data-[focus=true]:border-brand-500/50',
                                input: 'text-sm font-semibold text-white placeholder:text-white/30',
                            }}
                            value={searchSummoner}
                            onChange={(e) => setSearchSummoner(e.target.value)}
                        />

                        <button
                            type="button"
                            onClick={() => setShowUnassigned((prev) => !prev)}
                            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                                showUnassigned
                                    ? 'border-brand-500/30 bg-brand-500/15 text-brand-500'
                                    : 'border-white/5 bg-pb-graydark text-white/70'
                            }`}
                        >
                            <span
                                className={`flex h-4 w-4 items-center justify-center rounded border ${
                                    showUnassigned
                                        ? 'border-brand-500/40 bg-brand-500/20 text-brand-500'
                                        : 'border-white/15 bg-transparent text-transparent'
                                }`}
                            >
                                <Check className="h-3 w-3" />
                            </span>
                            Unassigned only
                        </button>
                    </div>
                    <span className="text-sm text-white/50">{total} summoners</span>
                </div>

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : (
                    <>
                        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                            <table className="w-full">
                                <thead>
                                    <tr className="bg-pb-grayhover/60 text-left">
                                        <th className="h-10 px-4 text-[11px] font-extrabold uppercase text-white/60">Summoner</th>
                                        <th className="h-10 px-4 text-[11px] font-extrabold uppercase text-white/60">Region</th>
                                        <th className="h-10 px-4 text-[11px] font-extrabold uppercase text-white/60">Rating</th>
                                        <th className="h-10 px-4 text-[11px] font-extrabold uppercase text-white/60">Player</th>
                                        <th className="h-10 px-4 text-[11px] font-extrabold uppercase text-white/60">Action</th>
                                    </tr>
                                </thead>
                            </table>

                            <VirtualList
                                items={summoners}
                                estimateSize={58}
                                className="min-h-[240px]"
                                renderItem={(summoner, index) => (
                                    <div
                                        className={`grid min-h-[58px] grid-cols-[minmax(0,1.8fr)_100px_180px_minmax(0,1.2fr)_170px] items-center border-b border-white/5 px-4 last:border-0 ${index % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                    >
                                        <div className="min-w-0 py-2.5">
                                            <span className="text-sm font-bold">{summoner.gameName}</span>
                                            <span className="text-sm text-white/40">#{summoner.tagLine}</span>
                                        </div>
                                        <div className="px-4 py-2.5 text-xs font-bold text-white/60">{summoner.region}</div>
                                        <div className="px-4 py-2.5">
                                            {summoner.rank ? (
                                                <RatingCell rank={summoner.rank} leaguePoints={summoner.leaguePoints ?? 0} />
                                            ) : (
                                                <span className="text-sm text-white/40">Unranked</span>
                                            )}
                                        </div>
                                        <div className="min-w-0 px-4 py-2.5">
                                            {summoner.player ? (
                                                <div className="flex items-center gap-2">
                                                    <img referrerPolicy="no-referrer" src={getPlayerImage(summoner.player.photo)} alt={summoner.player.rosterName} className="h-7 w-7 rounded-md object-cover" />
                                                    <span className="truncate text-sm font-bold text-brand-500">{summoner.player.rosterName}</span>
                                                </div>
                                            ) : (
                                                <span className="text-white/30">&mdash;</span>
                                            )}
                                        </div>
                                        <div className="flex gap-2 px-4 py-2.5">
                                            <Button
                                                size="sm"
                                                onClick={() => setSelectedSummoner(summoner)}
                                                className="h-9 rounded-xl bg-brand-500/15 px-3 text-xs font-bold text-brand-500"
                                            >
                                                {summoner.player ? 'Reassign' : 'Assign'}
                                            </Button>
                                            {summoner.player ? (
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleUnassign(summoner)}
                                                    className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-bold text-red-400"
                                                >
                                                    Unassign
                                                </Button>
                                            ) : null}
                                        </div>
                                    </div>
                                )}
                            />
                        </div>

                        <div ref={ref} className="h-1" />
                    </>
                )}
            </DashboardSection>

            <DashboardModal
                isOpen={!!selectedSummoner}
                onClose={closeModal}
                size="sm"
                title={`Assign Player to ${selectedSummoner?.gameName ?? ''}${selectedSummoner ? `#${selectedSummoner.tagLine}` : ''}`}
            >
                <Input
                    placeholder="Search player..."
                    autoFocus
                    classNames={{
                        inputWrapper: 'h-10 rounded-xl border border-white/5 bg-pb-graydark shadow-none data-[focus=true]:border-brand-500/50',
                        input: 'text-sm font-semibold text-white placeholder:text-white/30',
                    }}
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                />

                <div className="max-h-64 space-y-1 overflow-y-auto">
                    {isSearchingPlayers ? (
                        <div className="py-4 text-center text-white/50">Searching...</div>
                    ) : playerResults.length > 0 ? (
                        playerResults.map((player) => (
                            <button
                                key={player.id}
                                onClick={() => handleAssign(player)}
                                className="flex w-full items-center gap-3 rounded-xl border border-white/5 bg-pb-graydark p-3 text-left transition-colors hover:border-brand-500/30 hover:bg-white/[0.03]"
                            >
                                <img referrerPolicy="no-referrer" src={getPlayerImage(player.photo)} alt="" className="h-10 w-10 rounded-full object-cover" />
                                <div className="min-w-0">
                                    <div className="truncate font-medium">{player.rosterName}</div>
                                    {player.team ? (
                                        <div className="truncate text-sm text-white/50">{player.team.name}</div>
                                    ) : null}
                                </div>
                            </button>
                        ))
                    ) : playerSearch.length >= 2 ? (
                        <div className="py-4 text-center text-white/50">No players found</div>
                    ) : (
                        <div className="py-4 text-center text-white/50">Type to search players</div>
                    )}
                </div>
            </DashboardModal>
        </PageContent>
    )
}
