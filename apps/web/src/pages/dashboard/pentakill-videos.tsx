import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Link } from 'react-router-dom'
import { useDebounce } from 'use-debounce'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import type { DdragonChampion } from '@/lib/ddragon.ts'
import { getPlayerImage } from '@/lib/utils.ts'
import { DashboardSection, dashboardHelperClass, dashboardInputClass, dashboardLabelClass } from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'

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

interface Pagination {
    page: number
    limit: number
    total: number
    totalPages: number
}

function extractYoutubeId(url: string) {
    try {
        const parsed = new URL(url)
        if (parsed.hostname.includes('youtu.be')) return parsed.pathname.replace('/', '')
        if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/')[2] ?? null
        return parsed.searchParams.get('v')
    } catch {
        return null
    }
}

export function DashboardPentakillVideosPage() {
    const queryClient = useQueryClient()
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [form, setForm] = useState({
        id: null as number | null,
        playerId: null as number | null,
        playerLabel: '',
        championId: '',
        url: '',
    })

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

    const { data: result, isLoading } = useQuery({
        queryKey: ['dashboard-pentakill-videos', page, debouncedSearch],
        queryFn: () => adminApi.getPentakillVideos({ page, limit: 20, search: debouncedSearch }),
        staleTime: 30_000,
    })

    const rows: PentakillVideoRow[] = result?.data ?? []
    const pagination: Pagination | null = result?.pagination ?? null

    const invalidateList = async () => {
        await queryClient.invalidateQueries({ queryKey: ['dashboard-pentakill-videos'] })
    }

    const createMutation = useMutation({
        mutationFn: adminApi.createPentakillVideo,
        onSuccess: async () => {
            setForm({ id: null, playerId: null, playerLabel: '', championId: '', url: '' })
            await invalidateList()
        },
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, ...data }: { id: number; playerId: number; championId: number; url: string }) =>
            adminApi.updatePentakillVideo(id, data),
        onSuccess: async () => {
            setForm({ id: null, playerId: null, playerLabel: '', championId: '', url: '' })
            await invalidateList()
        },
    })

    const deleteMutation = useMutation({
        mutationFn: adminApi.deletePentakillVideo,
        onSuccess: invalidateList,
    })

    const submitDisabled = !form.playerId || !form.championId || !form.url.trim()

    return (
        <PageContent title="Pentakill Videos" subtitle="Manage manual YouTube highlight entries for player detail pages">
            <div className="grid grid-cols-1 xl:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
                <DashboardSection title={form.id ? 'Edit Entry' : 'Add Entry'} description="Select a player, champion, and YouTube URL.">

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
                                        .filter((champion) => !search.trim() || champion.name.toLowerCase().includes(search.trim().toLowerCase()))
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
                    </div>

                    <div className="flex gap-2">
                        <Button
                            className="h-10 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white"
                            isDisabled={submitDisabled || createMutation.isPending || updateMutation.isPending}
                            onClick={() => {
                                const payload = {
                                    playerId: Number(form.playerId),
                                    championId: Number(form.championId),
                                    url: form.url.trim(),
                                }
                                if (form.id) return void updateMutation.mutate({ id: form.id, ...payload })
                                createMutation.mutate(payload)
                            }}
                        >
                            {form.id ? 'Save Changes' : 'Create Entry'}
                        </Button>
                        <Button
                            variant="ghost"
                            className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                            isDisabled={!form.id && !form.playerId && !form.championId && !form.url}
                            onClick={() => {
                                setForm({ id: null, playerId: null, playerLabel: '', championId: '', url: '' })
                            }}
                        >
                            Reset
                        </Button>
                    </div>
                </DashboardSection>

                <DashboardSection>
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <input
                            type="text"
                            placeholder="Search by player..."
                            className={`${dashboardInputClass} md:w-[320px]`}
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value)
                                setPage(1)
                            }}
                        />
                        {pagination && <span className="text-sm text-white/50">{pagination.total} pentakill videos</span>}
                    </div>

                    {isLoading ? (
                        <div className="text-center py-12 text-white/50">Loading...</div>
                    ) : rows.length === 0 ? (
                        <div className="text-center py-12 text-white/50">No pentakill videos found</div>
                    ) : (
                        <>
                            <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                                <div className="hidden lg:flex items-center bg-pb-grayhover/60">
                                    <div className="flex-1 min-w-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Player</div>
                                    <div className="w-[200px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Champion</div>
                                    <div className="w-[200px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Video</div>
                                    <div className="w-[160px] shrink-0 h-10 px-4 flex items-center text-[11px] uppercase font-extrabold text-white/60">Actions</div>
                                </div>

                                {rows.map((row, idx) => {
                                    const champion = championOptions.find((item) => Number(item.key) === row.championId)
                                    const youtubeId = extractYoutubeId(row.url)

                                    return (
                                        <div
                                            key={row.id}
                                            className={`flex items-center min-h-[64px] border-b border-white/5 last:border-0 px-4 ${idx % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                        >
                                            <div className="flex-1 min-w-0 py-3">
                                                <Link to={`/player/${row.playerSlug}`} className="flex items-center gap-2.5 min-w-0 group">
                                                    <img referrerPolicy="no-referrer" src={getPlayerImage(row.playerPhoto)} alt={row.playerRosterName} className="w-9 h-9 object-cover rounded-lg bg-[#151515] flex-shrink-0" />
                                                    <div className="min-w-0">
                                                        <div className="text-sm font-bold text-white group-hover:text-brand-500 truncate">{row.playerRosterName}</div>
                                                        <div className="text-xs text-white/45 truncate">{row.playerSlug}</div>
                                                    </div>
                                                </Link>
                                            </div>

                                            <div className="w-[200px] shrink-0 py-3">
                                                {champion ? (
                                                    <div className="flex items-center gap-2.5">
                                                        <img referrerPolicy="no-referrer" src={getChampionIcon(champion.image.full)} alt={champion.name} className="w-8 h-8 rounded-lg object-cover" />
                                                        <div className="text-sm font-bold truncate">{champion.name}</div>
                                                    </div>
                                                ) : (
                                                    <div className="text-xs text-white/50">#{row.championId}</div>
                                                )}
                                            </div>

                                            <div className="w-[200px] shrink-0 py-3">
                                                <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-sm text-brand-500 hover:text-brand-400 truncate block">
                                                    {youtubeId ?? row.url}
                                                </a>
                                            </div>

                                            <div className="w-[160px] shrink-0 py-3 flex gap-2">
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
                                })}
                            </div>

                            {pagination && pagination.totalPages > 1 && (
                                <div className="flex items-center justify-center gap-2">
                                    <Button onClick={() => setPage(p => Math.max(1, p - 1))} isDisabled={page === 1} variant="ghost" className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white">Previous</Button>
                                    <span className="text-white/60 px-4">Page {page} of {pagination.totalPages}</span>
                                    <Button onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))} isDisabled={page === pagination.totalPages} variant="ghost" className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white">Next</Button>
                                </div>
                            )}
                        </>
                    )}
                </DashboardSection>
            </div>
        </PageContent>
    )
}
