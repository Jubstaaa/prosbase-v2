import { useState, useCallback } from 'react'
import { SearchInput } from '@/components/search-input.tsx'
import { Button } from '@heroui/react'
import { useQuery } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { Check, Download, Plus } from 'lucide-react'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { useSummonerMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { getPlayerImage } from '@/lib/images.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import { useConfirmDialog } from '@/components/use-confirm-dialog.ts'
import { DashboardConfirmDialog, DashboardError, DashboardModal, DashboardSection } from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { loadRegionOptions } from '@/pages/dashboard/assign-region-options.ts'
import { AddSummonerModal } from '@/pages/dashboard/assign-add-summoner-modal.tsx'
import { SummonerRow, type Summoner } from '@/pages/dashboard/assign-summoner-row.tsx'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'

export function DashboardAssignPage() {
    const [showUnassigned, setShowUnassigned] = useState(false)
    const [searchSummoner, setSearchSummoner] = useState('')
    const [debouncedSearchSummoner] = useDebounce(searchSummoner, 350)

    const [selectedSummoner, setSelectedSummoner] = useState<Summoner | null>(null)
    const [selectedPlayerLabel, setSelectedPlayerLabel] = useState('')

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

    const closeAssignModal = useCallback(() => {
        setSelectedSummoner(null)
        setSelectedPlayerLabel('')
        setActionError('')
    }, [])

    const closeAddModal = useCallback(() => setIsAddModalOpen(false), [])

    const handleSummonerSaved = useCallback((message: string) => {
        setIsAddModalOpen(false)
        setSuccess(message)
    }, [])

    const openAssignModal = useCallback((summoner: Summoner) => {
        setSelectedSummoner(summoner)
        setSelectedPlayerLabel(summoner.player?.rosterName ?? '')
    }, [])

    const openAddModal = useCallback(() => {
        setSuccess('')
        setIsAddModalOpen(true)
    }, [])

    const handleAssign = useCallback(
        async (playerId: number | null) => {
            if (!selectedSummoner) return
            setActionError('')
            try {
                await summonerMutations.assign.mutateAsync({ summonerId: selectedSummoner.puuid, playerId })
                closeAssignModal()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to assign player'))
            }
        },
        [selectedSummoner, closeAssignModal, summonerMutations.assign],
    )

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
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <SearchInput
                            label="Search summoners"
                            placeholder="Search summoner..."
                            value={searchSummoner}
                            onChange={setSearchSummoner}
                            className="md:w-72 md:flex-none"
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

                        <AsyncSelect
                            queryKey={['admin', 'options', 'summoner-regions']}
                            placeholder="All servers"
                            value={regionFilter || null}
                            selectedOptions={regionFilter ? [{ value: regionFilter, label: regionFilter }] : []}
                            onChange={(value) => setRegionFilter(typeof value === 'string' ? value : '')}
                            className="md:w-52"
                            loadOptions={loadRegionOptions}
                        />

                        <a
                            href={adminApi.exportSummonersUrl({
                                unassigned: showUnassigned || undefined,
                                region: regionFilter || undefined,
                                search: debouncedSearchSummoner || undefined,
                            })}
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                        >
                            <Download className="h-4 w-4" />
                            Excel
                        </a>

                        <Button className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white" onPress={openAddModal}>
                            <Plus className="h-4 w-4" />
                            Add Summoner
                        </Button>
                    </div>
                    <span className="text-sm text-white/50">{total} summoners</span>
                </div>

                {!selectedSummoner && <DashboardError message={actionError} />}
                <DashboardError message={loadError} onRetry={() => void refetch()} />

                {success ? (
                    <div role="status" className="rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-green-400">
                        {success}
                    </div>
                ) : null}

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : (
                    <>
                        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                            <table className="w-full">
                                <thead>
                                    <tr className="bg-pb-grayhover/60 text-left">
                                        <th className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60">Summoner</th>
                                        <th className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60">Region</th>
                                        <th className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60">Rating</th>
                                        <th className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60">Player</th>
                                        <th className="h-10 px-4 text-2xs font-extrabold uppercase text-white/60">Action</th>
                                    </tr>
                                </thead>
                            </table>
                            <VirtualList
                                items={summoners}
                                estimateSize={58}
                                className="min-h-[240px]"
                                renderItem={(summoner, index) => (
                                    <SummonerRow
                                        key={summoner.puuid}
                                        summoner={summoner}
                                        index={index}
                                        onAssign={openAssignModal}
                                        onUnassign={handleUnassign}
                                        onDelete={handleDelete}
                                    />
                                )}
                            />
                        </div>

                        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                    </>
                )}
            </DashboardSection>

            <DashboardModal
                isOpen={!!selectedSummoner}
                onClose={closeAssignModal}
                size="sm"
                title={`Assign Player to ${selectedSummoner?.gameName ?? ''}${selectedSummoner ? `#${selectedSummoner.tagLine}` : ''}`}
                description="Search and select a player."
            >
                <AsyncSelect
                    queryKey={['admin', 'options', 'assign-player-select']}
                    placeholder="Search player..."
                    value={selectedSummoner?.player ? String(selectedSummoner.player.id) : null}
                    onChange={(value, option) => {
                        const nextValue = typeof value === 'string' ? value : null
                        if (!nextValue) return
                        const nextOption = option && !Array.isArray(option) ? option : null
                        setSelectedPlayerLabel(nextOption?.label ?? '')
                        void handleAssign(Number(nextValue))
                    }}
                    loadOptions={async ({ search }) => {
                        if (search.trim().length < 2) return { data: [] }
                        const players = await adminApi.searchPlayers(search.trim())
                        return {
                            data: players.map((player) => ({
                                value: String(player.id),
                                label: player.rosterName ?? '',
                                subtitle: player.team?.name ?? player.slug,
                                imageUrl: getPlayerImage(player.photo),
                            })),
                        }
                    }}
                    renderValue={() => selectedPlayerLabel || 'Select player'}
                />
                <DashboardError message={actionError} />
            </DashboardModal>

            <AddSummonerModal isOpen={isAddModalOpen} onClose={closeAddModal} onSaved={handleSummonerSaved} />

            <DashboardConfirmDialog {...confirmDialogProps} />
        </PageContent>
    )
}
