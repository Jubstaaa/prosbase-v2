import { useState } from 'react'
import { useDebounce } from 'use-debounce'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import { DashboardConfirmDialog, DashboardError, DashboardSection } from '@/components/dashboard-ui.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { useManualPlayers, usePlayerActions } from '@/pages/dashboard/players/use-manual-players.ts'
import type { AccountsFilter, SourceFilter } from '@/pages/dashboard/players/players.types.ts'
import { PlayersToolbar } from '@/pages/dashboard/players/players-toolbar.tsx'
import { PlayerRow } from '@/pages/dashboard/players/players-row.tsx'
import { PlayerEditorModal } from '@/pages/dashboard/players/players-editor-modal.tsx'
import { PlayerMergeModal } from '@/pages/dashboard/players/players-merge-modal.tsx'

export function DashboardPlayersPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>('manual')
    const [accountsFilter, setAccountsFilter] = useState<AccountsFilter>('')
    const [page, setPage] = useFilteredPage(debouncedSearch, sourceFilter, accountsFilter)

    const { players, loadError, total, totalPages, isLoading, refetch } = useManualPlayers({
        page,
        search: debouncedSearch,
        source: sourceFilter,
        accounts: accountsFilter,
    })
    const actions = usePlayerActions()

    return (
        <PageContent
            title="Players"
            subtitle="Manage manual players, browse Leaguepedia records, and merge manual players into them when automation catches up"
        >
            <DashboardSection>
                <PlayersToolbar
                    search={search}
                    onSearchChange={setSearch}
                    sourceFilter={sourceFilter}
                    onSourceFilterChange={setSourceFilter}
                    accountsFilter={accountsFilter}
                    onAccountsFilterChange={setAccountsFilter}
                    exportHref={adminApi.exportPlayersUrl({
                        search: debouncedSearch || undefined,
                        source: sourceFilter,
                        accounts: accountsFilter || undefined,
                    })}
                    onAdd={actions.openCreateModal}
                    total={total}
                />

                {!actions.isEditorOpen && !actions.isMergeOpen && <DashboardError message={actions.actionError} />}
                <DashboardError message={loadError} onRetry={() => void refetch()} />

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : players.length === 0 ? (
                    !loadError && <div className="py-12 text-center text-white/50">No players match these filters</div>
                ) : (
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                        {players.map((player, index) => (
                            <PlayerRow
                                key={player.id}
                                player={player}
                                index={index}
                                onToggleWomenLeague={actions.toggleWomenLeague}
                                onEdit={actions.openEditModal}
                                onMerge={actions.openMergeModal}
                                onDelete={actions.deletePlayer}
                            />
                        ))}
                    </div>
                )}

                <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </DashboardSection>

            <PlayerEditorModal
                isOpen={actions.isEditorOpen}
                isEditing={actions.editingPlayer !== null}
                form={actions.form}
                setField={actions.setField}
                isSubmitting={actions.isSubmitting}
                isUploading={actions.isUploading}
                actionError={actions.actionError}
                onClose={actions.resetForm}
                onSave={actions.savePlayer}
                fileInputRef={actions.fileInputRef}
                onUploadClick={actions.handleUploadClick}
                onFileChange={actions.handleFileChange}
            />

            <PlayerMergeModal
                isOpen={actions.isMergeOpen}
                onClose={actions.closeMergeModal}
                onMerge={actions.mergePlayer}
                isSubmitting={actions.isSubmitting}
                actionError={actions.actionError}
                targetId={actions.mergeTargetId}
                targetOption={actions.mergeTargetOption}
                onTargetIdChange={actions.setMergeTargetId}
                onTargetOptionChange={actions.setMergeTargetOption}
            />

            <DashboardConfirmDialog {...actions.confirmDialogProps} />
        </PageContent>
    )
}
