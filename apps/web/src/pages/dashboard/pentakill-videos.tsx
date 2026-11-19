import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import type { DdragonChampion } from '@/lib/ddragon.ts'
import { extractYoutubeId, getPlayerImage } from '@/lib/utils.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import {
    DashboardError,
    DashboardModal,
    DashboardSection,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'

interface PentakillVideoRow {
    id: number
    url: string
    championId: number
    createdAt: string
    updatedAt: string | null
    playerId: number
    playerSlug: string
    playerRosterName: string
    playerPhoto: string | null
}

const emptyForm = {
    id: null as number | null,
    playerId: null as number | null,
    playerLabel: '',
    championId: '',
    url: '',
}

export function DashboardPentakillVideosPage() {
    const queryClient = useQueryClient()
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [form, setForm] = useState(emptyForm)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [page, setPage] = useFilteredPage(debouncedSearch)

    const { data: championData } = useQuery({
        queryKey: ['ddragon-champions'],
        queryFn: fetchChampions,
        staleTime: Infinity,
    })

    const championOptions = useMemo(() => {
        if (!championData) return []
        return Object.values(championData).sort((a, b) => a.name.localeCompare(b.name))
    }, [championData])

    const selectedChampion = useMemo<DdragonChampion | null>(
        () => championOptions.find((champion) => champion.key === form.championId) ?? null,
        [championOptions, form.championId],
    )

    const { data, isLoading, isError, error } = useQuery({
        queryKey: ['dashboard-pentakill-videos', page, debouncedSearch],
        queryFn: () =>
            adminApi.getPentakillVideos({
                page,
                limit: 20,
                search: debouncedSearch || undefined,
            }),
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    })

    const rows: PentakillVideoRow[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load pentakill videos') : null
    const total = data?.pagination?.total ?? 0
    const totalPages = data?.pagination?.totalPages ?? 1

    const invalidateList = async () => {
        await queryClient.invalidateQueries({ queryKey: ['dashboard-pentakill-videos'] })
    }

    const createMutation = useMutation({
        mutationFn: adminApi.createPentakillVideo,
        onSuccess: async () => {
            closeModal()
            await invalidateList()
        },
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, ...payload }: { id: number; playerId: number; championId: number; url: string }) =>
            adminApi.updatePentakillVideo(id, payload),
        onSuccess: async () => {
            closeModal()
            await invalidateList()
        },
    })

    const deleteMutation = useMutation({
        mutationFn: adminApi.deletePentakillVideo,
        onSuccess: invalidateList,
    })

    const closeModal = () => {
        setIsModalOpen(false)
        setForm(emptyForm)
        createMutation.reset()
        updateMutation.reset()
    }

    const submitDisabled = !form.playerId || !form.championId || !form.url.trim()

    return (
        <PageContent title="Pentakill Videos" subtitle="Manage manual YouTube highlight entries for player detail pages">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <input
                            type="text"
                            placeholder="Search by player..."
                            className={`${dashboardInputClass} md:w-[320px]`}
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            onClick={() => {
                                setForm(emptyForm)
                                setIsModalOpen(true)
                            }}
                        >
                            Add Entry
                        </Button>
                    </div>
                    <span className={dashboardHelperClass}>{total} pentakill videos</span>
                </div>

                <DashboardError message={deleteMutation.error?.message} />
                <DashboardError message={loadError} />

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
                                renderItem={(row, idx) => {
                                    const champion = championOptions.find((item) => Number(item.key) === row.championId)
                                    const youtubeId = extractYoutubeId(row.url)

                                    return (
                                        <div
                                            key={row.id}
                                            className={`flex items-center min-h-[64px] border-b border-white/5 last:border-0 px-4 ${idx % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                        >
                                            <div className="flex-1 min-w-0 py-3">
                                                <Link to={`/player/${row.playerSlug}`} className="group flex items-center gap-2.5 min-w-0">
                                                    <img
                                                        referrerPolicy="no-referrer"
                                                        src={getPlayerImage(row.playerPhoto)}
                                                        alt={row.playerRosterName}
                                                        className="h-9 w-9 flex-shrink-0 rounded-lg bg-[#151515] object-cover"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="truncate text-sm font-bold text-white group-hover:text-brand-500">
                                                            {row.playerRosterName}
                                                        </div>
                                                        <div className="truncate text-xs text-white/45">{row.playerSlug}</div>
                                                    </div>
                                                </Link>
                                            </div>

                                            <div className="w-[200px] shrink-0 py-3">
                                                {champion ? (
                                                    <div className="flex items-center gap-2.5">
                                                        <img
                                                            referrerPolicy="no-referrer"
                                                            src={getChampionIcon(champion.image.full)}
                                                            alt={champion.name}
                                                            className="w-8 h-8 rounded-lg object-cover"
                                                        />
                                                        <div className="truncate text-sm font-bold">{champion.name}</div>
                                                    </div>
                                                ) : (
                                                    <div className="text-xs text-white/50">#{row.championId}</div>
                                                )}
                                            </div>

                                            <div className="w-[200px] shrink-0 py-3">
                                                <a
                                                    href={row.url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="block truncate text-sm text-brand-500 hover:text-brand-400"
                                                >
                                                    {youtubeId ?? row.url}
                                                </a>
                                            </div>

                                            <div className="flex w-[160px] shrink-0 gap-2 py-3">
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-9 rounded-xl bg-pb-graymid px-3 text-xs font-semibold text-white"
                                                    onClick={() => {
                                                        setForm({
                                                            id: row.id,
                                                            playerId: row.playerId,
                                                            playerLabel: row.playerRosterName,
                                                            championId: String(row.championId),
                                                            url: row.url,
                                                        })
                                                        setIsModalOpen(true)
                                                    }}
                                                >
                                                    Edit
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-semibold text-red-300"
                                                    isDisabled={deleteMutation.isPending}
                                                    onClick={() => deleteMutation.mutate(row.id)}
                                                >
                                                    Delete
                                                </Button>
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

            <DashboardModal
                isOpen={isModalOpen}
                onClose={closeModal}
                size="md"
                title={form.id ? 'Edit Entry' : 'Add Entry'}
                description="Select a player, champion, and YouTube URL."
                footer={
                    <>
                        <Button
                            variant="ghost"
                            className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                            onClick={closeModal}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            isDisabled={submitDisabled || createMutation.isPending || updateMutation.isPending}
                            onClick={() => {
                                const payload = {
                                    playerId: Number(form.playerId),
                                    championId: Number(form.championId),
                                    url: form.url.trim(),
                                }
                                if (form.id) {
                                    updateMutation.mutate({ id: form.id, ...payload })
                                    return
                                }
                                createMutation.mutate(payload)
                            }}
                        >
                            {form.id ? 'Save Changes' : 'Create Entry'}
                        </Button>
                    </>
                }
            >
                <div className="space-y-3">
                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Player</label>
                        <AsyncSelect
                            queryKey="dashboard-pentakill-video-players"
                            placeholder="Search player..."
                            value={form.playerId ? String(form.playerId) : null}
                            onChange={(value, option) => {
                                const nextValue = typeof value === 'string' ? value : null
                                if (!nextValue) {
                                    setForm((prev) => ({ ...prev, playerId: null, playerLabel: '' }))
                                    return
                                }
                                const nextOption = option && !Array.isArray(option) ? option : null
                                setForm((prev) => ({
                                    ...prev,
                                    playerId: Number(nextValue),
                                    playerLabel: nextOption?.label ?? prev.playerLabel,
                                }))
                            }}
                            loadOptions={async ({ search }) => {
                                if (search.trim().length < 2) return { data: [] }
                                const players = await adminApi.searchPlayers(search.trim())
                                return {
                                    data: players.map((player: any) => ({
                                        value: String(player.id),
                                        label: player.rosterName,
                                        subtitle: player.slug,
                                        imageUrl: getPlayerImage(player.photo),
                                    })),
                                }
                            }}
                            renderValue={() => form.playerLabel || 'Selected player'}
                        />
                    </div>

                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Champion</label>
                        <AsyncSelect
                            queryKey="dashboard-pentakill-video-champions"
                            placeholder="Select champion"
                            value={form.championId || null}
                            onChange={(value) => setForm((prev) => ({ ...prev, championId: typeof value === 'string' ? value : '' }))}
                            loadOptions={async ({ search }) => ({
                                data: championOptions
                                    .filter(
                                        (champion) => !search.trim() || champion.name.toLowerCase().includes(search.trim().toLowerCase()),
                                    )
                                    .map((champion) => ({
                                        value: champion.key,
                                        label: champion.name,
                                        imageUrl: getChampionIcon(champion.image.full),
                                    })),
                            })}
                            renderValue={() => selectedChampion?.name ?? 'Selected champion'}
                        />
                    </div>

                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>YouTube URL</label>
                        <input
                            type="text"
                            value={form.url}
                            onChange={(e) => setForm((prev) => ({ ...prev, url: e.target.value }))}
                            placeholder="https://www.youtube.com/watch?v=..."
                            className={dashboardInputClass}
                        />
                    </div>

                    <DashboardError message={(createMutation.error ?? updateMutation.error)?.message} />
                </div>
            </DashboardModal>
        </PageContent>
    )
}
