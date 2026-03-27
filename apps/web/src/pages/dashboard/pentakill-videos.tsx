import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Link } from 'react-router-dom'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { fetchChampions, getChampionIcon } from '@/lib/ddragon.ts'
import { getPlayerImage } from '@/lib/utils.ts'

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
    const [playerSearch, setPlayerSearch] = useState('')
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

    const { data: playerResults = [] } = useQuery({
        queryKey: ['dashboard-player-search', playerSearch],
        queryFn: () => adminApi.searchPlayers(playerSearch),
        enabled: playerSearch.trim().length >= 2,
        staleTime: 30_000,
    })

    const { data: result, isLoading } = useQuery({
        queryKey: ['dashboard-pentakill-videos', page, search],
        queryFn: () => adminApi.getPentakillVideos({ page, limit: 20, search }),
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
            setPlayerSearch('')
            await invalidateList()
        },
    })

    const updateMutation = useMutation({
        mutationFn: ({ id, ...data }: { id: number; playerId: number; championId: number; url: string }) =>
            adminApi.updatePentakillVideo(id, data),
        onSuccess: async () => {
            setForm({ id: null, playerId: null, playerLabel: '', championId: '', url: '' })
            setPlayerSearch('')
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
                <div className="bg-pb-graymid rounded-2xl border border-white/5 p-5 space-y-4">
                    <div>
                        <h2 className="text-lg font-bold">{form.id ? 'Edit Entry' : 'Add Entry'}</h2>
                        <p className="text-sm text-white/50 mt-1">Select a player, champion, and YouTube URL.</p>
                    </div>

                    <div className="space-y-3">
                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase text-white/45">Player</label>
                            <input
                                type="text"
                                value={form.playerLabel || playerSearch}
                                onChange={(e) => {
                                    setForm((prev) => ({ ...prev, playerId: null, playerLabel: '' }))
                                    setPlayerSearch(e.target.value)
                                }}
                                placeholder="Search player..."
                                className="w-full bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                            />
                            {playerSearch.trim().length >= 2 && !form.playerId && (
                                <div className="max-h-56 overflow-auto rounded-xl border border-white/5 bg-pb-graydark">
                                    {playerResults.length > 0 ? playerResults.map((player: any) => (
                                        <button
                                            key={player.id}
                                            type="button"
                                            onClick={() => {
                                                setForm((prev) => ({
                                                    ...prev,
                                                    playerId: player.id,
                                                    playerLabel: player.rosterName,
                                                }))
                                                setPlayerSearch('')
                                            }}
                                            className="w-full px-3 py-2 text-left hover:bg-white/5 transition-colors border-b border-white/5 last:border-0"
                                        >
                                            <div className="text-sm font-semibold">{player.rosterName}</div>
                                            <div className="text-xs text-white/45">{player.slug}</div>
                                        </button>
                                    )) : (
                                        <div className="px-3 py-3 text-sm text-white/45">No player found</div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase text-white/45">Champion</label>
                            <select
                                value={form.championId}
                                onChange={(e) => setForm((prev) => ({ ...prev, championId: e.target.value }))}
                                className="w-full bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                            >
                                <option value="">Select champion</option>
                                {championOptions.map((champion) => (
                                    <option key={champion.key} value={champion.key}>
                                        {champion.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase text-white/45">YouTube URL</label>
                            <input
                                type="text"
                                value={form.url}
                                onChange={(e) => setForm((prev) => ({ ...prev, url: e.target.value }))}
                                placeholder="https://www.youtube.com/watch?v=..."
                                className="w-full bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                            />
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <Button
                            className="bg-brand-500 text-white"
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
                            className="bg-pb-graydark"
                            isDisabled={!form.id && !form.playerId && !form.championId && !form.url}
                            onClick={() => {
                                setForm({ id: null, playerId: null, playerLabel: '', championId: '', url: '' })
                                setPlayerSearch('')
                            }}
                        >
                            Reset
                        </Button>
                    </div>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                        <input
                            type="text"
                            placeholder="Search by player..."
                            className="w-[280px] bg-pb-graydark border border-white/5 rounded-xl px-4 h-10 text-sm text-white outline-none focus:border-brand-500/50 transition-colors"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value)
                                setPage(1)
                            }}
                        />
                        {pagination && <span className="text-white/50">{pagination.total} pentakill videos</span>}
                    </div>

                    {isLoading ? (
                        <div className="text-center py-12 text-white/50">Loading...</div>
                    ) : rows.length === 0 ? (
                        <div className="text-center py-12 text-white/50">No pentakill videos found</div>
                    ) : (
                        <>
                            <div className="bg-pb-graymid rounded-2xl overflow-hidden border border-white/5">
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
                                                    className="bg-pb-graydark"
                                                    onClick={() => {
                                                        setForm({
                                                            id: row.id,
                                                            playerId: row.playerId,
                                                            playerLabel: row.playerRosterName,
                                                            championId: String(row.championId),
                                                            url: row.url,
                                                        })
                                                        setPlayerSearch('')
                                                    }}
                                                >
                                                    Edit
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="bg-red-500/15 text-red-300"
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
                                    <Button onClick={() => setPage(p => Math.max(1, p - 1))} isDisabled={page === 1} variant="ghost" className="bg-pb-graymid">Previous</Button>
                                    <span className="text-white/60 px-4">Page {page} of {pagination.totalPages}</span>
                                    <Button onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))} isDisabled={page === pagination.totalPages} variant="ghost" className="bg-pb-graymid">Next</Button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </PageContent>
    )
}
