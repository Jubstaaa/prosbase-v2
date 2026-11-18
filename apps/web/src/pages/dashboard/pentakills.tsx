import { useCallback, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import { getPlayerImage } from '@/lib/utils.ts'
import { useFilteredPage } from '@/hooks/use-filtered-page.ts'
import type { DdragonChampion } from '@/lib/ddragon.ts'
import { DashboardError, DashboardSection, dashboardHelperClass, dashboardInputClass } from '@/components/dashboard-ui.tsx'
import { Pagination } from '@/components/pagination.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'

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

export function DashboardPentakillsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [page, setPage] = useFilteredPage(debouncedSearch)

    const { data: championData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['dashboard-pentakills', page, debouncedSearch],
        queryFn: () =>
            adminApi.getPentakills({
                page,
                limit: 20,
                search: debouncedSearch || undefined,
            }),
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    })

    const rows: PentakillRow[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load pentakills') : null
    const total = data?.pagination?.total ?? 0
    const totalPages = data?.pagination?.totalPages ?? 1

    const formatDate = useCallback((timestamp: number) => {
        return new Date(timestamp).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }, [])

    const getChampion = useCallback(
        (championId: number): DdragonChampion | null => {
            if (!championData) return null
            return Object.values(championData).find((champion) => Number(champion.key) === championId) ?? null
        },
        [championData],
    )

    return (
        <PageContent title="Pentakills" subtitle="Recent pentakill events from collected matches">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <input
                        type="text"
                        placeholder="Search by summoner..."
                        className={`${dashboardInputClass} md:w-[320px]`}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    <span className={dashboardHelperClass}>{total} matches with pentakills</span>
                </div>

                <DashboardError message={loadError} />

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : rows.length === 0 ? (
                    !loadError && <div className="py-12 text-center text-white/50">No pentakill matches found</div>
                ) : (
                    <>
                        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                            <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                                <div className="flex-1 min-w-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">
                                    Player
                                </div>
                                <div className="w-[180px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">
                                    Champion
                                </div>
                                <div className="w-[120px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">
                                    KDA
                                </div>
                                <div className="w-[100px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">
                                    Penta
                                </div>
                                <div className="w-[190px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">
                                    Date
                                </div>
                            </div>
                            <VirtualList
                                items={rows}
                                estimateSize={56}
                                className="min-h-[240px]"
                                renderItem={(row, idx) => {
                                    const champion = getChampion(row.championId)

                                    return (
                                        <div
                                            key={`${row.summonerId}-${row.createdAt}-${idx}`}
                                            className={`flex items-center min-h-[56px] border-b border-white/5 px-4 last:border-0 ${idx % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                        >
                                            <div className="flex-1 min-w-0 py-2">
                                                {row.playerSlug ? (
                                                    <Link
                                                        to={`/player/${row.playerSlug}`}
                                                        className="group flex min-w-0 items-center gap-2.5"
                                                    >
                                                        <img
                                                            referrerPolicy="no-referrer"
                                                            src={getPlayerImage(row.playerPhoto)}
                                                            alt={row.playerRosterName ?? row.summonerGameName}
                                                            className="h-8 w-8 flex-shrink-0 rounded-lg bg-[#151515] object-cover"
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="truncate text-sm font-bold text-white group-hover:text-brand-500">
                                                                {row.playerRosterName ?? row.summonerGameName}
                                                            </div>
                                                            <div className="truncate text-xs text-white/50">
                                                                {row.summonerGameName}
                                                                <span className="text-white/40">#{row.summonerTagLine}</span>
                                                            </div>
                                                        </div>
                                                    </Link>
                                                ) : (
                                                    <>
                                                        <div className="truncate text-sm font-bold">
                                                            {row.summonerGameName}
                                                            <span className="text-white/40">#{row.summonerTagLine}</span>
                                                        </div>
                                                        <div className="truncate text-xs text-white/50">No player assigned</div>
                                                    </>
                                                )}
                                            </div>

                                            <div className="w-[180px] shrink-0 py-2">
                                                {champion ? (
                                                    <div className="flex items-center gap-2.5">
                                                        <img
                                                            referrerPolicy="no-referrer"
                                                            src={getChampionIcon(champion.image.full)}
                                                            alt={champion.name}
                                                            className="h-8 w-8 rounded-lg object-cover"
                                                        />
                                                        <div className="truncate text-sm font-bold">{champion.name}</div>
                                                    </div>
                                                ) : (
                                                    <div className="text-xs text-white/50">#{row.championId}</div>
                                                )}
                                            </div>
                                            <div className="w-[120px] shrink-0 text-sm font-bold tabular-nums">
                                                {row.kills}/{row.deaths}/{row.assists}
                                            </div>
                                            <div className="w-[100px] shrink-0">
                                                <span className="inline-flex rounded bg-yellow-500/20 px-2 py-1 text-xs font-bold text-yellow-400">
                                                    {row.pentaKills}x
                                                </span>
                                            </div>
                                            <div className="w-[190px] shrink-0 text-xs text-white/50">
                                                {formatDate(new Date(row.createdAt).getTime())}
                                            </div>
                                        </div>
                                    )
                                }}
                            />
                        </div>

                        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                    </>
                )}
            </DashboardSection>
        </PageContent>
    )
}
