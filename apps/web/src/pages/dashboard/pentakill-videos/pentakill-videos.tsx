import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useDebounce } from 'use-debounce'

import type { DdragonChampion } from '@/lib/lol/ddragon.ts'

import { SearchInput } from '@/components/filters/search-input.tsx'
import { PageContent } from '@/components/shared/page-content.tsx'
import { VirtualList } from '@/components/shared/virtual-list.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
    DashboardConfirmDialog,
    DashboardError,
    dashboardHelperClass,
    DashboardListState,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { useConfirmDialog } from '@/hooks/use-confirm-dialog.ts'
import { getErrorMessage } from '@/lib/api-core.ts'
import { useChampions } from '@/lib/lol/use-ddragon.ts'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { usePentakillVideoMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'

import {
    type PentakillVideoForm,
    PentakillVideoFormModal,
} from './pentakill-video-form-modal.tsx'
import {
    type PentakillVideo,
    PentakillVideoRow,
} from './pentakill-video-row.tsx'

const NEW_ENTRY: PentakillVideoForm = {
    championId: '',
    id: null,
    playerId: null,
    playerLabel: '',
    url: '',
}

export function DashboardPentakillVideosPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [editing, setEditing] = useState<null | PentakillVideoForm>(null)
    const {
        championOptions,
        isLoading,
        loadError,
        page,
        refetch,
        rows,
        setPage,
        total,
        totalPages,
    } = useVideoListing(debouncedSearch)

    const { remove: deleteMutation, save: saveMutation } =
        usePentakillVideoMutations()
    const { confirm, dialogProps: confirmDialogProps } = useConfirmDialog()

    const handleDelete = async (row: PentakillVideo) => {
        const ok = await confirm({
            message: `Delete ${row.playerRosterName ?? row.playerSlug}'s pentakill video?`,
            title: 'Delete pentakill video',
        })
        if (ok) deleteMutation.mutate(row.id)
    }

    return (
        <PageContent
            subtitle="Manage manual YouTube highlight entries for player detail pages"
            title="Pentakill Videos">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <VideoToolbar
                        onAdd={() => {
                            setEditing(NEW_ENTRY)
                        }}
                        onSearchChange={setSearch}
                        search={search}
                    />
                    <span className={dashboardHelperClass}>
                        {total} pentakill videos
                    </span>
                </div>

                <DashboardError message={deleteMutation.error?.message} />
                <DashboardError
                    message={loadError}
                    onRetry={() => void refetch()}
                />

                <DashboardListState
                    emptyMessage={
                        loadError ? null : 'No pentakill videos found'
                    }
                    isEmpty={rows.length === 0}
                    isLoading={isLoading}>
                    <VideoTable
                        championOptions={championOptions}
                        isDeleting={deleteMutation.isPending}
                        onDelete={video => void handleDelete(video)}
                        onEdit={video => {
                            setEditing(formFromVideo(video))
                        }}
                        page={page}
                        rows={rows}
                        setPage={setPage}
                        totalPages={totalPages}
                    />
                </DashboardListState>
            </DashboardSection>

            {editing && (
                <PentakillVideoFormModal
                    champions={championOptions}
                    initial={editing}
                    key={editing.id ?? 'new'}
                    onClose={() => {
                        setEditing(null)
                    }}
                    save={saveMutation}
                />
            )}

            <DashboardConfirmDialog {...confirmDialogProps} />
        </PageContent>
    )
}

function formFromVideo(video: PentakillVideo): PentakillVideoForm {
    return {
        championId: String(video.championId),
        id: video.id,
        playerId: video.playerId,
        playerLabel: video.playerRosterName ?? '',
        url: video.url,
    }
}

function useVideoListing(debouncedSearch: string) {
    const [page, setPage] = useFilteredPage(debouncedSearch)

    const { data: championData } = useChampions()

    const championOptions = useMemo(() => {
        if (!championData) return []
        return Object.values(championData).sort((a, b) =>
            a.name.localeCompare(b.name)
        )
    }, [championData])

    const { data, error, isError, isLoading, refetch } = useQuery(
        adminQueries.pentakillVideos({
            limit: 20,
            page,
            search: debouncedSearch || undefined,
        })
    )

    const rows: PentakillVideo[] = data?.data ?? []
    const loadError = isError
        ? getErrorMessage(error, 'Failed to load pentakill videos')
        : null
    const { total, totalPages } = pageTotals(data?.meta)

    return {
        championOptions,
        isLoading,
        loadError,
        page,
        refetch,
        rows,
        setPage,
        total,
        totalPages,
    }
}

function VideoTable({
    championOptions,
    isDeleting,
    onDelete,
    onEdit,
    page,
    rows,
    setPage,
    totalPages,
}: {
    championOptions: DdragonChampion[]
    isDeleting: boolean
    onDelete: (video: PentakillVideo) => void
    onEdit: (video: PentakillVideo) => void
    page: number
    rows: PentakillVideo[]
    setPage: (page: number) => void
    totalPages: number
}) {
    return (
        <>
            <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                <VideoTableHeader />
                <VirtualList
                    className="min-h-[240px]"
                    estimateSize={64}
                    items={rows}
                    renderItem={(row, index) => (
                        <PentakillVideoRow
                            champion={championOptions.find(
                                item => Number(item.key) === row.championId
                            )}
                            index={index}
                            isDeleting={isDeleting}
                            key={row.id}
                            onDelete={onDelete}
                            onEdit={onEdit}
                            row={row}
                        />
                    )}
                />
            </div>
            <Pagination
                onChange={setPage}
                page={page}
                totalPages={totalPages}
            />
        </>
    )
}

function VideoTableHeader() {
    return (
        <div className="hidden lg:flex items-center bg-pb-grayhover/60">
            <div className="flex-1 min-w-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                Player
            </div>
            <div className="w-[200px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                Champion
            </div>
            <div className="w-[200px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                Video
            </div>
            <div className="w-[160px] shrink-0 h-10 px-4 flex items-center text-2xs uppercase font-extrabold text-white/60">
                Actions
            </div>
        </div>
    )
}

function VideoToolbar({
    onAdd,
    onSearchChange,
    search,
}: {
    onAdd: () => void
    onSearchChange: (search: string) => void
    search: string
}) {
    return (
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <SearchInput
                className="md:w-[320px] md:flex-none"
                label="Search videos by player"
                onChange={onSearchChange}
                placeholder="Search by player..."
                value={search}
            />
            <Button
                className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                onClick={onAdd}
                type="button">
                Add Entry
            </Button>
        </div>
    )
}
