import { useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import { getPlayerImage } from '@/lib/utils.ts'
import type { DdragonChampion } from '@/lib/ddragon.ts'
import { DashboardSection, dashboardInputClass } from '@/components/dashboard-ui.tsx'

interface PentakillRow {
    summonerId: string
    summonerGameName: string
    summonerTagLine: string
    playerRosterName: string | null
    playerPhoto: string | null
    playerSlug: string | null
    championId: number
    pentaKills: number
    kills: number
    deaths: number
    assists: number
    createdAt: string
}

interface Pagination {
    page: number
    limit: number
    total: number
    totalPages: number
}

export function DashboardPentakillsPage() {
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)

    const { data: championData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const { data: result, isLoading } = useQuery({
        queryKey: ['dashboard-pentakills', page, debouncedSearch],
        queryFn: () => adminApi.getPentakills({ page, limit: 20, search: debouncedSearch }),
        staleTime: 30 * 1000,
    })
    const rows: PentakillRow[] = result?.data ?? []
    const pagination: Pagination | null = result?.pagination ?? null

    const formatDate = useCallback((timestamp: number) => {
        return new Date(timestamp).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }, [])

    const getChampion = useCallback((championId: number): DdragonChampion | null => {
        if (!championData) return null
        return Object.values(championData).find(c => Number(c.key) === championId) ?? null
    }, [championData])

    return (
        <PageContent title="Pentakills" subtitle="Recent pentakill events from collected matches">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <input
                        type="text"
                        placeholder="Search by summoner..."
                        className={`${dashboardInputClass} md:w-[320px]`}
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value)
                            setPage(1)
                        }}
                    />

                    {pagination && (
                        <span className="text-sm text-white/50">
                            {pagination.total} matches with pentakills
                        </span>
                    )}
                </div>

                {isLoading ? (
                    <div className="text-center py-12 text-white/50">Loading...</div>
                ) : rows.length === 0 ? (
                    <div className="text-center py-12 text-white/50">No pentakill matches found</div>
                ) : (
                    <>
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                        <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                            <div className="flex-1 min-w-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Player</div>
                            <div className="w-[180px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Champion</div>
                            <div className="w-[120px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">KDA</div>
                            <div className="w-[100px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Penta</div>
                            <div className="w-[190px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Date</div>
                        </div>

                        {rows.map((row, idx) => {
                            const champion = getChampion(row.championId)

                            return (
                                <div
                                    key={`${row.summonerId}-${row.createdAt}-${idx}`}
                                    className={`flex items-center min-h-[52px] border-b border-white/5 last:border-0 px-4 ${idx % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                >
                                    <div className="flex-1 min-w-0 py-2">
                                        {row.playerSlug ? (
                                            <Link to={`/player/${row.playerSlug}`} className="flex items-center gap-2.5 min-w-0 group">
                                                <img referrerPolicy="no-referrer"
                                                    src={getPlayerImage(row.playerPhoto)}
                                                    alt={row.playerRosterName ?? row.summonerGameName}
                                                    className="w-8 h-8 object-cover rounded-lg bg-[#151515] flex-shrink-0"
                                                />
                                                <div className="min-w-0">
                                                    <div className="text-sm font-bold text-white group-hover:text-brand-500 truncate">
                                                        {row.playerRosterName ?? row.summonerGameName}
                                                    </div>
                                                    <div className="text-xs text-white/50 truncate">
                                                        {row.summonerGameName}
                                                        <span className="text-white/40">#{row.summonerTagLine}</span>
                                                    </div>
                                                </div>
                                            </Link>
                                        ) : (
                                            <>
                                                <div className="text-sm font-bold truncate">
                                                    {row.summonerGameName}
                                                    <span className="text-white/40">#{row.summonerTagLine}</span>
                                                </div>
                                                <div className="text-xs text-white/50 truncate">No player assigned</div>
                                            </>
                                        )}
                                    </div>

                                    <div className="w-[180px] shrink-0 py-2">
                                        {champion ? (
                                            <div className="flex items-center gap-2.5">
                                                <img referrerPolicy="no-referrer"
                                                    src={getChampionIcon(champion.image.full)}
                                                    alt={champion.name}
                                                    className="w-8 h-8 rounded-lg object-cover"
                                                />
                                                <div className="text-sm font-bold truncate">{champion.name}</div>
                                            </div>
                                        ) : (
                                            <div className="text-xs text-white/50">#{row.championId}</div>
                                        )}
                                    </div>
                                    <div className="w-[120px] shrink-0 text-sm font-bold tabular-nums">{row.kills}/{row.deaths}/{row.assists}</div>
                                    <div className="w-[100px] shrink-0">
                                        <span className="inline-flex px-2 py-1 rounded bg-yellow-500/20 text-yellow-400 text-xs font-bold">
                                            {row.pentaKills}x
                                        </span>
                                    </div>
                                    <div className="w-[190px] shrink-0 text-xs text-white/50">
                                        {formatDate(new Date(row.createdAt).getTime())}
                                    </div>
                                </div>
                            )
                        })}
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
        </PageContent>
    )
}
