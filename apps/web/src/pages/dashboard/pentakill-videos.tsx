import { useMemo, useState } from 'react'
import { SearchInput } from '@/components/search-input.tsx'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { useDebounce } from 'use-debounce'
import { useChampions } from '@/lib/use-ddragon.ts'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { usePentakillVideoMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import { useConfirmDialog } from '@/components/use-confirm-dialog.ts'
import { DashboardConfirmDialog, DashboardError, DashboardSection, dashboardHelperClass } from '@/components/dashboard-ui.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { PentakillVideoFormModal, type PentakillVideoForm } from './pentakill-video-form-modal.tsx'
import { PentakillVideoRow, type PentakillVideo } from './pentakill-video-row.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { pageTotals } from '@/pages/dashboard/page-totals.ts'

const NEW_ENTRY: PentakillVideoForm = { id: null, playerId: null, playerLabel: '', championId: '', url: '' }

export function DashboardPentakillVideosPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [editing, setEditing] = useState<PentakillVideoForm | null>(null)
    const [page, setPage] = useFilteredPage(debouncedSearch)

    const { data: championData } = useChampions()

    const championOptions = useMemo(() => {
        if (!championData) return []
        return Object.values(championData).sort((a, b) => a.name.localeCompare(b.name))
    }, [championData])

    const { data, isLoading, isError, error, refetch } = useQuery(
        adminQueries.pentakillVideos({ page, limit: 20, search: debouncedSearch || undefined }),
    )

    const rows: PentakillVideo[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load pentakill videos') : null
    const { total, totalPages } = pageTotals(data?.meta)

    const { save: saveMutation, remove: deleteMutation } = usePentakillVideoMutations()
    const { confirm, dialogProps: confirmDialogProps } = useConfirmDialog()

    const handleDelete = async (row: PentakillVideo) => {
        const ok = await confirm({
            title: 'Delete pentakill video',
            message: `Delete ${row.playerRosterName ?? row.playerSlug}'s pentakill video?`,
        })
        if (ok) deleteMutation.mutate(row.id)
    }

    return (
        <PageContent title="Pentakill Videos" subtitle="Manage manual YouTube highlight entries for player detail pages">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <SearchInput
                            label="Search videos by player"
                            placeholder="Search by player..."
                            value={search}
                            onChange={setSearch}
                            className="md:w-[320px] md:flex-none"
                        />
                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            onPress={() => setEditing(NEW_ENTRY)}
                        >
                            Add Entry
                        </Button>
                    </div>
                    <span className={dashboardHelperClass}>{total} pentakill videos</span>
                </div>

                <DashboardError message={deleteMutation.error?.message} />
                <DashboardError message={loadError} onRetry={() => void refetch()} />

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : rows.length === 0 ? (
                    !loadError && <div className="py-12 text-center text-white/50">No pentakill videos found</div>
                ) : (
                    <>
                        <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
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
                            <VirtualList
                                items={rows}
                                estimateSize={64}
                                className="min-h-[240px]"
                                renderItem={(row, index) => (
                                    <PentakillVideoRow
                                        key={row.id}
                                        row={row}
                                        index={index}
                                        champion={championOptions.find((item) => Number(item.key) === row.championId)}
                                        isDeleting={deleteMutation.isPending}
                                        onEdit={(video) =>
                                            setEditing({
                                                id: video.id,
                                                playerId: video.playerId,
                                                playerLabel: video.playerRosterName ?? '',
                                                championId: String(video.championId),
                                                url: video.url,
                                            })
                                        }
                                        onDelete={(video) => void handleDelete(video)}
                                    />
                                )}
                            />
                        </div>
                        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
                    </>
                )}
            </DashboardSection>

            {editing && (
                <PentakillVideoFormModal
                    key={editing.id ?? 'new'}
                    initial={editing}
                    champions={championOptions}
                    save={saveMutation}
                    onClose={() => setEditing(null)}
                />
            )}

            <DashboardConfirmDialog {...confirmDialogProps} />
        </PageContent>
    )
}
