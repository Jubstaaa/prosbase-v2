import { useState, useCallback, useEffect, useMemo } from 'react'
import { debounce } from 'lodash-es'
import { Button, Input, Modal } from '@heroui/react'
import { useDebounce } from 'use-debounce'
import { Check } from 'lucide-react'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { RatingCell } from '@/components/rating-cell.tsx'
import { getPlayerImage } from '@/lib/utils.ts'
import { DashboardSection } from '@/components/dashboard-ui.tsx'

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

interface Pagination {
    page: number
    limit: number
    total: number
    totalPages: number
}

export function DashboardAssignPage() {
    const [summoners, setSummoners] = useState<Summoner[]>([])
    const [pagination, setPagination] = useState<Pagination | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [showUnassigned, setShowUnassigned] = useState(false)
    const [searchSummoner, setSearchSummoner] = useState('')
    const [debouncedSearchSummoner] = useDebounce(searchSummoner, 350)

    const [selectedSummoner, setSelectedSummoner] = useState<Summoner | null>(null)
    const [playerSearch, setPlayerSearch] = useState('')
    const [playerResults, setPlayerResults] = useState<Player[]>([])
    const [isSearchingPlayers, setIsSearchingPlayers] = useState(false)

    const fetchSummoners = useCallback(async () => {
        setIsLoading(true)
        try {
            const result = await adminApi.getSummoners({
                page,
                limit: 20,
                unassigned: showUnassigned,
                search: debouncedSearchSummoner || undefined,
            })
            setSummoners(result.data)
            setPagination(result.pagination)
        } finally {
            setIsLoading(false)
        }
    }, [page, showUnassigned, debouncedSearchSummoner])

    useEffect(() => {
        fetchSummoners()
    }, [fetchSummoners])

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
            fetchSummoners()
        } catch {
            // silently fail — admin UI
        }
    }, [selectedSummoner, fetchSummoners])

    const handleUnassign = useCallback(async (summoner: Summoner) => {
        try {
            await adminApi.assignPlayer(summoner.id, null)
            fetchSummoners()
        } catch {
            // silently fail — admin UI
        }
    }, [fetchSummoners])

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
                            onChange={(e) => {
                                setSearchSummoner(e.target.value)
                                setPage(1)
                            }}
                        />

                        <button
                            type="button"
                            onClick={() => {
                                setShowUnassigned((prev) => !prev)
                                setPage(1)
                            }}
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
                    {pagination && <span className="text-sm text-white/50">{pagination.total} summoners</span>}
                </div>

                {isLoading ? (
                    <div className="text-center py-12 text-white/50">Loading...</div>
                ) : (
                    <>
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-pb-grayhover/60 text-left">
                                    <th className="h-10 px-4 text-[11px] uppercase font-extrabold text-white/60">Summoner</th>
                                    <th className="h-10 px-4 text-[11px] uppercase font-extrabold text-white/60">Region</th>
                                    <th className="h-10 px-4 text-[11px] uppercase font-extrabold text-white/60">Rating</th>
                                    <th className="h-10 px-4 text-[11px] uppercase font-extrabold text-white/60">Player</th>
                                    <th className="h-10 px-4 text-[11px] uppercase font-extrabold text-white/60">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summoners.map((summoner, index) => (
                                    <tr
                                        key={summoner.id}
                                        className={`border-b border-white/5 last:border-0 ${index % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                    >
                                        <td className="px-4 py-2.5">
                                            <span className="font-bold text-sm">{summoner.gameName}</span>
                                            <span className="text-white/40 text-sm">#{summoner.tagLine}</span>
                                        </td>
                                        <td className="px-4 py-2.5 text-xs font-bold text-white/60">{summoner.region}</td>
                                        <td className="px-4 py-2.5">
                                            {summoner.rank ? (
                                                <RatingCell
                                                    rank={summoner.rank}
                                                    leaguePoints={summoner.leaguePoints ?? 0}
                                                />
                                            ) : (
                                                <span className="text-white/40 text-sm">Unranked</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            {summoner.player ? (
                                                <div className="flex items-center gap-2">
                                                    <img referrerPolicy="no-referrer"
                                                        src={getPlayerImage(summoner.player.photo)}
                                                        alt={summoner.player.rosterName}
                                                        className="w-7 h-7 rounded-md object-cover"
                                                    />
                                                    <span className="text-brand-500 text-sm font-bold">{summoner.player.rosterName}</span>
                                                </div>
                                            ) : (
                                                <span className="text-white/30">&mdash;</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5">
                                            <div className="flex gap-2">
                                                <Button
                                                    size="sm"
                                                    onClick={() => setSelectedSummoner(summoner)}
                                                    className="h-9 rounded-xl bg-brand-500/15 px-3 text-xs font-bold text-brand-500"
                                                >
                                                    {summoner.player ? 'Reassign' : 'Assign'}
                                                </Button>
                                                {summoner.player && (
                                                    <Button
                                                        size="sm"
                                                        onClick={() => handleUnassign(summoner)}
                                                        className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-bold text-red-400"
                                                    >
                                                        Unassign
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {pagination && pagination.totalPages > 1 && (
                        <div className="flex items-center justify-center gap-2">
                            <Button
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                isDisabled={page === 1}
                                variant="ghost"
                                className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                            >
                                Previous
                            </Button>
                            <span className="text-white/60 px-4">
                                Page {page} of {pagination.totalPages}
                            </span>
                            <Button
                                onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
                                isDisabled={page === pagination.totalPages}
                                variant="ghost"
                                className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                            >
                                Next
                            </Button>
                        </div>
                    )}
                </>
                )}
            </DashboardSection>

            <Modal.Backdrop isOpen={!!selectedSummoner} onOpenChange={(open) => !open && closeModal()}>
                <Modal.Container size="sm">
                    <Modal.Dialog className="bg-pb-graymid border border-white/10">
                        <Modal.CloseTrigger />
                        <Modal.Header>
                            <Modal.Heading>
                                Assign Player to {selectedSummoner?.gameName}#{selectedSummoner?.tagLine}
                            </Modal.Heading>
                        </Modal.Header>
                        <Modal.Body className="space-y-3">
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

                            <div className="max-h-64 overflow-y-auto space-y-1">
                                {isSearchingPlayers ? (
                                    <div className="text-center py-4 text-white/50">Searching...</div>
                                ) : playerResults.length > 0 ? (
                                    playerResults.map(player => (
                                        <button
                                            key={player.id}
                                            onClick={() => handleAssign(player)}
                                            className="flex w-full items-center gap-3 rounded-xl border border-white/5 bg-pb-graydark p-3 text-left transition-colors hover:border-brand-500/30 hover:bg-white/[0.03]"
                                        >
                                            <img referrerPolicy="no-referrer"
                                                src={getPlayerImage(player.photo)}
                                                alt=""
                                                className="w-10 h-10 rounded-full object-cover"
                                            />
                                            <div className="min-w-0">
                                                <div className="truncate font-medium">{player.rosterName}</div>
                                                {player.team && (
                                                    <div className="truncate text-sm text-white/50">{player.team.name}</div>
                                                )}
                                            </div>
                                        </button>
                                    ))
                                ) : playerSearch.length >= 2 ? (
                                    <div className="text-center py-4 text-white/50">No players found</div>
                                ) : (
                                    <div className="text-center py-4 text-white/50">Type to search players</div>
                                )}
                            </div>
                        </Modal.Body>
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
        </PageContent>
    )
}
