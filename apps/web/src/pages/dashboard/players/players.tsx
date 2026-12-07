import { useState } from 'react'
import { useDebounce } from 'use-debounce'

import type {
    AccountsFilter,
    SourceFilter,
} from '@/pages/dashboard/players/players.types.ts'

import { PageContent } from '@/components/shared/page-content.tsx'
import {
    DashboardConfirmDialog,
    DashboardError,
    DashboardListState,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { adminApi } from '@/lib/admin-api.ts'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { PlayerEditorModal } from '@/pages/dashboard/players/players-editor-modal.tsx'
import { PlayerMergeModal } from '@/pages/dashboard/players/players-merge-modal.tsx'
import { PlayerRow } from '@/pages/dashboard/players/players-row.tsx'
import { PlayersToolbar } from '@/pages/dashboard/players/players-toolbar.tsx'
import {
    useManualPlayers,
    usePlayerActions,
} from '@/pages/dashboard/players/use-manual-players.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'

export function DashboardPlayersPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>('manual')
    const [accountsFilter, setAccountsFilter] = useState<AccountsFilter>('')
    const [page, setPage] = useFilteredPage(
        debouncedSearch,
        sourceFilter,
        accountsFilter
    )

    const { isLoading, loadError, players, refetch, total, totalPages } =
        useManualPlayers({
            accounts: accountsFilter,
            page,
            search: debouncedSearch,
            source: sourceFilter,
        })
    const actions = usePlayerActions()

    return (
        <PageContent
            subtitle="Manage manual players, browse Leaguepedia records, and merge manual players into them when automation catches up"
            title="Players">
            <DashboardSection>
                <PlayersToolbar
                    accountsFilter={accountsFilter}
                    exportHref={adminApi.exportPlayersUrl({
                        accounts: accountsFilter || undefined,
                        search: debouncedSearch || undefined,
                        source: sourceFilter,
                    })}
                    onAccountsFilterChange={setAccountsFilter}
                    onAdd={actions.openCreateModal}
                    onSearchChange={setSearch}
                    onSourceFilterChange={setSourceFilter}
                    search={search}
                    sourceFilter={sourceFilter}
                    total={total}
                />

                {!actions.isEditorOpen && !actions.isMergeOpen && (
                    <DashboardError message={actions.actionError} />
                )}
                <DashboardError
                    message={loadError}
                    onRetry={() => void refetch()}
                />

                <PlayersList
                    actions={actions}
                    isLoading={isLoading}
                    loadError={loadError}
                    players={players}
                />

                <Pagination
                    onChange={setPage}
                    page={page}
                    totalPages={totalPages}
                />
            </DashboardSection>

            <PlayerEditorModal
                actionError={actions.actionError}
                fileInputRef={actions.fileInputRef}
                form={actions.form}
                isEditing={actions.editingPlayer !== null}
                isOpen={actions.isEditorOpen}
                isSubmitting={actions.isSubmitting}
                isUploading={actions.isUploading}
                onClose={actions.resetForm}
                onFileChange={event => void actions.handleFileChange(event)}
                onSave={actions.savePlayer}
                onUploadClick={actions.handleUploadClick}
                setField={actions.setField}
            />

            <PlayerMergeModal
                actionError={actions.actionError}
                isOpen={actions.isMergeOpen}
                isSubmitting={actions.isSubmitting}
                onClose={actions.closeMergeModal}
                onMerge={() => void actions.mergePlayer()}
                onTargetIdChange={actions.setMergeTargetId}
                onTargetOptionChange={actions.setMergeTargetOption}
                targetId={actions.mergeTargetId}
                targetOption={actions.mergeTargetOption}
            />

            <DashboardConfirmDialog {...actions.confirmDialogProps} />
        </PageContent>
    )
}

function PlayersList({
    actions,
    isLoading,
    loadError,
    players,
}: {
    actions: ReturnType<typeof usePlayerActions>
    isLoading: boolean
    loadError: null | string
    players: ReturnType<typeof useManualPlayers>['players']
}) {
    return (
        <DashboardListState
            emptyMessage={loadError ? null : 'No players match these filters'}
            isEmpty={players.length === 0}
            isLoading={isLoading}>
            <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                {players.map((player, index) => (
                    <PlayerRow
                        index={index}
                        key={player.id}
                        onDelete={player => void actions.deletePlayer(player)}
                        onEdit={actions.openEditModal}
                        onMerge={actions.openMergeModal}
                        onToggleWomenLeague={player =>
                            void actions.toggleWomenLeague(player)
                        }
                        player={player}
                    />
                ))}
            </div>
        </DashboardListState>
    )
}
