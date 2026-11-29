import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { useDebounce } from 'use-debounce'

import type { AdminApiResult } from '@/lib/admin-api.ts'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { PageContent } from '@/components/ui/page-content.tsx'
import { VirtualList } from '@/components/ui/virtual-list.tsx'
import {
    DashboardError,
    dashboardHelperClass,
    DashboardListState,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { getErrorMessage } from '@/lib/api-core.ts'
import { formatDateTime } from '@/lib/format.ts'
import { getPlayerImage } from '@/lib/images.ts'
import { getChampionIcon } from '@/lib/lol/ddragon.ts'
import { useChampionsByKey } from '@/lib/lol/use-ddragon.ts'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'

type PentakillRow = AdminApiResult<'getPentakills'>['data'][number]

export function DashboardPentakillsPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [page, setPage] = useFilteredPage(debouncedSearch)

    const { data: champions } = useChampionsByKey()

    const { data, error, isError, isLoading, refetch } = useQuery(
        adminQueries.pentakills({
            limit: 20,
            page,
            search: debouncedSearch || undefined,
        })
    )

    const rows: PentakillRow[] = data?.data ?? []
    const loadError = isError
        ? getErrorMessage(error, 'Failed to load pentakills')
        : null
    const { total, totalPages } = pageTotals(data?.meta)

    return (
        <PageContent
            subtitle="Recent pentakill events from collected matches"
            title="Pentakills">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <SearchInput
                        className="md:w-[320px] md:flex-none"
                        label="Search pentakills by summoner"
                        onChange={setSearch}
                        placeholder="Search by summoner..."
                        value={search}
                    />
                    <span className={dashboardHelperClass}>
                        {total} matches with pentakills
                    </span>
                </div>

                <DashboardError
                    message={loadError}
                    onRetry={() => void refetch()}
                />

                <DashboardListState
                    emptyMessage={
                        loadError ? null : 'No pentakill matches found'
                    }
                    isEmpty={rows.length === 0}
                    isLoading={isLoading}>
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
                                className="min-h-[240px]"
                                estimateSize={56}
                                items={rows}
                                renderItem={(row, idx) => {
                                    const champion =
                                        row.championId == null
                                            ? undefined
                                            : champions?.get(row.championId)

                                    return (
                                        <div
                                            className={`flex items-center min-h-[56px] border-b border-white/5 px-4 last:border-0 ${idx % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                            key={`${row.summonerId}-${row.createdAt}-${idx}`}>
                                            <div className="flex-1 min-w-0 py-2">
                                                {row.playerSlug ? (
                                                    <Link
                                                        className="group flex min-w-0 items-center gap-2.5"
                                                        to={`/player/${row.playerSlug}`}>
                                                        <img
                                                            alt={
                                                                row.playerRosterName ??
                                                                row.summonerGameName
                                                            }
                                                            className="h-8 w-8 flex-shrink-0 rounded-lg bg-[#151515] object-cover"
                                                            referrerPolicy="no-referrer"
                                                            src={getPlayerImage(
                                                                row.playerPhoto
                                                            )}
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="truncate text-sm font-bold text-white group-hover:text-brand-500">
                                                                {row.playerRosterName ??
                                                                    row.summonerGameName}
                                                            </div>
                                                            <div className="truncate text-xs text-white/50">
                                                                {
                                                                    row.summonerGameName
                                                                }
                                                                <span className="text-white/40">
                                                                    #
                                                                    {
                                                                        row.summonerTagLine
                                                                    }
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </Link>
                                                ) : (
                                                    <>
                                                        <div className="truncate text-sm font-bold">
                                                            {
                                                                row.summonerGameName
                                                            }
                                                            <span className="text-white/40">
                                                                #
                                                                {
                                                                    row.summonerTagLine
                                                                }
                                                            </span>
                                                        </div>
                                                        <div className="truncate text-xs text-white/50">
                                                            No player assigned
                                                        </div>
                                                    </>
                                                )}
                                            </div>

                                            <div className="w-[180px] shrink-0 py-2">
                                                {champion ? (
                                                    <div className="flex items-center gap-2.5">
                                                        <img
                                                            alt={champion.name}
                                                            className="h-8 w-8 rounded-lg object-cover"
                                                            referrerPolicy="no-referrer"
                                                            src={getChampionIcon(
                                                                champion.image
                                                                    .full
                                                            )}
                                                        />
                                                        <div className="truncate text-sm font-bold">
                                                            {champion.name}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="text-xs text-white/50">
                                                        #{row.championId}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="w-[120px] shrink-0 text-sm font-bold tabular-nums">
                                                {row.kills}/{row.deaths}/
                                                {row.assists}
                                            </div>
                                            <div className="w-[100px] shrink-0">
                                                <span className="inline-flex rounded bg-yellow-500/20 px-2 py-1 text-xs font-bold text-yellow-400">
                                                    {row.pentaKills}x
                                                </span>
                                            </div>
                                            <div className="w-[190px] shrink-0 text-xs text-white/50">
                                                {formatDateTime(
                                                    row.createdAt ?? 0
                                                )}
                                            </div>
                                        </div>
                                    )
                                }}
                            />
                        </div>

                        <Pagination
                            onChange={setPage}
                            page={page}
                            totalPages={totalPages}
                        />
                    </>
                </DashboardListState>
            </DashboardSection>
        </PageContent>
    )
}
