import { useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import { useConfirmDialog } from '@/components/use-confirm-dialog.ts'
import { DashboardConfirmDialog, DashboardError, DashboardListState, DashboardSection } from '@/components/dashboard-ui.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { AddSummonerModal } from '@/pages/dashboard/assign/assign-add-summoner-modal.tsx'
import { AssignPlayerModal } from './assign-player-modal.tsx'
import type { Summoner } from '@/pages/dashboard/assign/assign-summoner-row.tsx'
import { AssignFilters } from '@/pages/dashboard/assign/assign-filters.tsx'
import { SummonerTable } from '@/pages/dashboard/assign/assign-summoner-table.tsx'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'

export function DashboardAssignPage() {
    const [showUnassigned, setShowUnassigned] = useState(false)
    const [searchSummoner, setSearchSummoner] = useState('')
    const [debouncedSearchSummoner] = useDebounce(searchSummoner, 350)

    const [selectedSummoner, setSelectedSummoner] = useState<Summoner | null>(null)

    const [isAddModalOpen, setIsAddModalOpen] = useState(false)
    const [success, setSuccess] = useState('')
    const [actionError, setActionError] = useState('')

    const [regionFilter, setRegionFilter] = useState('')
    const { confirm, dialogProps: confirmDialogProps } = useConfirmDialog()
    const summonerMutations = useSummonerMutations()
    const [page, setPage] = useFilteredPage(debouncedSearchSummoner, showUnassigned, regionFilter)

    const {
        data,
        isLoading,
        isError,
        error: loadFailure,
        refetch,
    } = useQuery(
        adminQueries.summoners({
            page,
            limit: 20,
            unassigned: showUnassigned,
            region: regionFilter || undefined,
            search: debouncedSearchSummoner || undefined,
        }),
    )

    const summoners: Summoner[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(loadFailure, 'Failed to load summoners') : null
    const { total, totalPages } = pageTotals(data?.meta)

    const closeAddModal = useCallback(() => setIsAddModalOpen(false), [])

    const handleSummonerSaved = useCallback((message: string) => {
        setIsAddModalOpen(false)
        setSuccess(message)
    }, [])

    const openAssignModal = useCallback((summoner: Summoner) => {
        setActionError('')
        setSelectedSummoner(summoner)
    }, [])

    const openAddModal = useCallback(() => {
        setSuccess('')
        setIsAddModalOpen(true)
    }, [])

    const handleUnassign = useCallback(
        async (summoner: Summoner) => {
            setActionError('')
            try {
                await summonerMutations.assign.mutateAsync({ summonerId: summoner.puuid, playerId: null })
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to unassign player'))
            }
        },
        [summonerMutations.assign],
    )

    const handleDelete = useCallback(
        async (summoner: Summoner) => {
            const ok = await confirm({
                title: 'Delete summoner',
                message: `Delete ${summoner.gameName}#${summoner.tagLine} from database?`,
            })
            if (!ok) return

            setActionError('')
            try {
                await summonerMutations.remove.mutateAsync(summoner.puuid)
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to delete summoner'))
            }
        },
        [confirm, summonerMutations.remove],
    )

    return (
        <PageContent title="Summoners" subtitle="Add, assign, reassign, and manage summoners from one place">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <AssignFilters
                        search={searchSummoner}
                        onSearchChange={setSearchSummoner}
                        showUnassigned={showUnassigned}
                        onToggleUnassigned={() => setShowUnassigned((prev) => !prev)}
                        region={regionFilter}
                        onRegionChange={setRegionFilter}
                        exportUrl={adminApi.exportSummonersUrl({
                            unassigned: showUnassigned || undefined,
                            region: regionFilter || undefined,
                            search: debouncedSearchSummoner || undefined,
                        })}
                        onAdd={openAddModal}
                    />
                    <span className="text-sm text-white/50">{total} summoners</span>
                </div>

                {!selectedSummoner && <DashboardError message={actionError} />}
                <DashboardError message={loadError} onRetry={() => void refetch()} />

                {success ? (
                    <div role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-green-400">
                        {success}
                    </div>
                ) : null}

                <DashboardListState isLoading={isLoading} isEmpty={false} emptyMessage={null}>
                    <SummonerTable summoners={summoners} onAssign={openAssignModal} onUnassign={handleUnassign} onDelete={handleDelete} />
                    <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                </DashboardListState>
            </DashboardSection>

            {selectedSummoner && (
                <AssignPlayerModal
                    key={selectedSummoner.puuid}
                    summoner={selectedSummoner}
                    assign={summonerMutations.assign}
                    onClose={() => setSelectedSummoner(null)}
                />
            )}

            <AddSummonerModal isOpen={isAddModalOpen} onClose={closeAddModal} onSaved={handleSummonerSaved} />

            <DashboardConfirmDialog {...confirmDialogProps} />
        </PageContent>
    )
}
