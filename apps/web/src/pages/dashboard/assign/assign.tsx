import { useQuery } from '@tanstack/react-query'
import {
    type Dispatch,
    type SetStateAction,
    useCallback,
    useState,
} from 'react'
import { useDebounce } from 'use-debounce'

import type { Summoner } from '@/pages/dashboard/assign/assign-summoner-row.tsx'

import { PageContent } from '@/components/shared/page-content.tsx'
import {
    DashboardConfirmDialog,
    DashboardError,
    DashboardListState,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { useConfirmDialog } from '@/hooks/use-confirm-dialog.ts'
import { adminApi } from '@/lib/admin-api.ts'
import { getErrorMessage } from '@/lib/api-core.ts'
import { AddSummonerModal } from '@/pages/dashboard/assign/assign-add-summoner-modal.tsx'
import { AssignFilters } from '@/pages/dashboard/assign/assign-filters.tsx'
import { SummonerTable } from '@/pages/dashboard/assign/assign-summoner-table.tsx'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'

import { AssignPlayerModal } from './assign-player-modal.tsx'

interface SummonerActionsOptions {
    confirm: ReturnType<typeof useConfirmDialog>['confirm']
    setActionError: (message: string) => void
    summonerMutations: ReturnType<typeof useSummonerMutations>
}

export function DashboardAssignPage() {
    const [showUnassigned, setShowUnassigned] = useState(false)
    const [searchSummoner, setSearchSummoner] = useState('')
    const [debouncedSearchSummoner] = useDebounce(searchSummoner, 350)

    const [selectedSummoner, setSelectedSummoner] = useState<null | Summoner>(
        null
    )

    const [isAddModalOpen, setIsAddModalOpen] = useState(false)
    const [success, setSuccess] = useState('')
    const [actionError, setActionError] = useState('')

    const [regionFilter, setRegionFilter] = useState('')
    const { confirm, dialogProps: confirmDialogProps } = useConfirmDialog()
    const summonerMutations = useSummonerMutations()
    const {
        isLoading,
        loadError,
        page,
        refetch,
        setPage,
        summoners,
        total,
        totalPages,
    } = useSummonerListing({
        debouncedSearchSummoner,
        regionFilter,
        showUnassigned,
    })

    const closeAddModal = useCallback(() => {
        setIsAddModalOpen(false)
    }, [])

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

    const { handleDelete, handleUnassign } = useSummonerActions({
        confirm,
        setActionError,
        summonerMutations,
    })

    return (
        <PageContent
            subtitle="Add, assign, reassign, and manage summoners from one place"
            title="Summoners">
            <DashboardSection>
                <AssignToolbar
                    debouncedSearchSummoner={debouncedSearchSummoner}
                    onAdd={openAddModal}
                    regionFilter={regionFilter}
                    searchSummoner={searchSummoner}
                    setRegionFilter={setRegionFilter}
                    setSearchSummoner={setSearchSummoner}
                    setShowUnassigned={setShowUnassigned}
                    showUnassigned={showUnassigned}
                    total={total}
                />

                {!selectedSummoner && <DashboardError message={actionError} />}
                <DashboardError
                    message={loadError}
                    onRetry={() => void refetch()}
                />

                {success ? <SuccessBanner success={success} /> : null}

                <SummonerListing
                    handleDelete={handleDelete}
                    handleUnassign={handleUnassign}
                    isLoading={isLoading}
                    onAssign={openAssignModal}
                    page={page}
                    setPage={setPage}
                    summoners={summoners}
                    totalPages={totalPages}
                />
            </DashboardSection>

            {selectedSummoner && (
                <AssignPlayerModal
                    assign={summonerMutations.assign}
                    key={selectedSummoner.puuid}
                    onClose={() => {
                        setSelectedSummoner(null)
                    }}
                    summoner={selectedSummoner}
                />
            )}

            <AddSummonerModal
                isOpen={isAddModalOpen}
                onClose={closeAddModal}
                onSaved={handleSummonerSaved}
            />

            <DashboardConfirmDialog {...confirmDialogProps} />
        </PageContent>
    )
}

function AssignToolbar({
    debouncedSearchSummoner,
    onAdd,
    regionFilter,
    searchSummoner,
    setRegionFilter,
    setSearchSummoner,
    setShowUnassigned,
    showUnassigned,
    total,
}: {
    debouncedSearchSummoner: string
    onAdd: () => void
    regionFilter: string
    searchSummoner: string
    setRegionFilter: (region: string) => void
    setSearchSummoner: (search: string) => void
    setShowUnassigned: Dispatch<SetStateAction<boolean>>
    showUnassigned: boolean
    total: number
}) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <AssignFilters
                exportUrl={adminApi.exportSummonersUrl({
                    region: regionFilter || undefined,
                    search: debouncedSearchSummoner || undefined,
                    unassigned: showUnassigned || undefined,
                })}
                onAdd={onAdd}
                onRegionChange={setRegionFilter}
                onSearchChange={setSearchSummoner}
                onToggleUnassigned={() => {
                    setShowUnassigned(prev => !prev)
                }}
                region={regionFilter}
                search={searchSummoner}
                showUnassigned={showUnassigned}
            />
            <span className="text-sm text-white/50">{total} summoners</span>
        </div>
    )
}

function SuccessBanner({ success }: { success: string }) {
    return (
        <div
            className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-green-400"
            role="status">
            {success}
        </div>
    )
}

function SummonerListing({
    handleDelete,
    handleUnassign,
    isLoading,
    onAssign,
    page,
    setPage,
    summoners,
    totalPages,
}: {
    handleDelete: (summoner: Summoner) => Promise<void>
    handleUnassign: (summoner: Summoner) => Promise<void>
    isLoading: boolean
    onAssign: (summoner: Summoner) => void
    page: number
    setPage: (page: number) => void
    summoners: Summoner[]
    totalPages: number
}) {
    return (
        <DashboardListState
            emptyMessage={null}
            isEmpty={false}
            isLoading={isLoading}>
            <SummonerTable
                onAssign={onAssign}
                onDelete={summoner => void handleDelete(summoner)}
                onUnassign={summoner => void handleUnassign(summoner)}
                summoners={summoners}
            />
            <Pagination
                onChange={setPage}
                page={page}
                totalPages={totalPages}
            />
        </DashboardListState>
    )
}

function useSummonerActions({
    confirm,
    setActionError,
    summonerMutations,
}: SummonerActionsOptions) {
    const handleUnassign = useCallback(
        async (summoner: Summoner) => {
            setActionError('')
            try {
                await summonerMutations.assign.mutateAsync({
                    playerId: null,
                    summonerId: summoner.puuid,
                })
            } catch (error) {
                setActionError(
                    getErrorMessage(error, 'Failed to unassign player')
                )
            }
        },
        [setActionError, summonerMutations.assign]
    )

    const handleDelete = useCallback(
        async (summoner: Summoner) => {
            const ok = await confirm({
                message: `Delete ${summoner.gameName}#${summoner.tagLine} from database?`,
                title: 'Delete summoner',
            })
            if (!ok) return

            setActionError('')
            try {
                await summonerMutations.remove.mutateAsync(summoner.puuid)
            } catch (error) {
                setActionError(
                    getErrorMessage(error, 'Failed to delete summoner')
                )
            }
        },
        [confirm, setActionError, summonerMutations.remove]
    )

    return { handleDelete, handleUnassign }
}

function useSummonerListing({
    debouncedSearchSummoner,
    regionFilter,
    showUnassigned,
}: {
    debouncedSearchSummoner: string
    regionFilter: string
    showUnassigned: boolean
}) {
    const [page, setPage] = useFilteredPage(
        debouncedSearchSummoner,
        showUnassigned,
        regionFilter
    )

    const {
        data,
        error: loadFailure,
        isError,
        isLoading,
        refetch,
    } = useQuery(
        adminQueries.summoners({
            limit: 20,
            page,
            region: regionFilter || undefined,
            search: debouncedSearchSummoner || undefined,
            unassigned: showUnassigned,
        })
    )

    const summoners: Summoner[] = data?.data ?? []
    const loadError = isError
        ? getErrorMessage(loadFailure, 'Failed to load summoners')
        : null
    const { total, totalPages } = pageTotals(data?.meta)

    return {
        isLoading,
        loadError,
        page,
        refetch,
        setPage,
        summoners,
        total,
        totalPages,
    }
}
