import { useState } from 'react'
import { SearchInput } from '@/components/search-input.tsx'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'
import { useChampionsByKey } from '@/lib/use-ddragon.ts'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { getErrorMessage, type AdminApiResult } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { getChampionIcon } from '@/lib/ddragon.ts'
import { formatDateTime } from '@/lib/format.ts'
import { getPlayerImage, SMALL_IMAGE_WIDTH } from '@/lib/images.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import { DashboardError, DashboardListState, DashboardSection, dashboardHelperClass } from '@/components/dashboard-ui.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'

type PentakillRow = AdminApiResult<'getPentakills'>['data'][number]

export function DashboardPentakillsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [page, setPage] = useFilteredPage(debouncedSearch)

    const { data: champions } = useChampionsByKey()

    const { data, isLoading, isError, error, refetch } = useQuery(
        adminQueries.pentakills({ page, limit: 20, search: debouncedSearch || undefined }),
    )

    const rows: PentakillRow[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load pentakills') : null
    const { total, totalPages } = pageTotals(data?.meta)

    return (
        <PageContent title="Pentakills" subtitle="Recent pentakill events from collected matches">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <SearchInput
                        label="Search pentakills by summoner"
                        placeholder="Search by summoner..."
                        value={search}
                        onChange={setSearch}
                        className="md:w-[320px] md:flex-none"
                    />
                    <span className={dashboardHelperClass}>{total} matches with pentakills</span>
                </div>

                <DashboardError message={loadError} onRetry={() => void refetch()} />

                <DashboardListState
                    isLoading={isLoading}
                    isEmpty={rows.length === 0}
                    emptyMessage={loadError ? null : 'No pentakill matches found'}
                >
                    <>
                        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                            <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                                <div className="flex-1 min-w-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                                    Player
                                </div>
                                <div className="w-[180px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                                    Champion
                                </div>
                                <div className="w-[120px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                                    KDA
                                </div>
                                <div className="w-[100px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                                    Penta
                                </div>
                                <div className="w-[190px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                                    Date
                                </div>
                            </div>
                            <VirtualList
                                items={rows}
                                estimateSize={56}
                                className="min-h-[240px]"
                                renderItem={(row, idx) => {
                                    const champion = row.championId == null ? undefined : champions?.get(row.championId)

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
                                                            src={getPlayerImage(row.playerPhoto, SMALL_IMAGE_WIDTH)}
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
                                                {formatDateTime(row.createdAt ?? 0)}
                                            </div>
                                        </div>
                                    )
                                }}
                            />
                        </div>

                        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                    </>
                </DashboardListState>
            </DashboardSection>
        </PageContent>
    )
}
