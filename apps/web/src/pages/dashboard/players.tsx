import { type ChangeEvent, useCallback, useRef, useState } from 'react'
import { Button } from '@heroui/react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { Download, ExternalLink, GitMerge, Pencil, Plus, Trash2, Upload, Venus } from 'lucide-react'
import { adminApi, api, getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { getPlayerImage, getTeamLogo } from '@/lib/utils.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import {
    DashboardError,
    DashboardModal,
    DashboardSection,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { AsyncSelect, type AsyncSelectOption } from '@/components/async-select.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'

interface ManualPlayer {
    id: number
    source: 'manual' | 'fandom'
    rosterName: string
    realName: string | null
    slug: string
    role: string | null
    teamId: number | null
    birthdate: string | null
    photo: string | null
    womenLeague: boolean | null
    team: { id: number; name: string; logo: string | null } | null
    nationalities: Array<{ countryCode: string }>
    socialLinks: Array<{ id: number; platform: string; link: string }>
    summoners: Array<{ id: string; gameName: string; tagLine: string; region: string }>
}

interface PlayerFormState {
    rosterName: string
    realName: string
    role: string
    birthdate: string
    teamId: string | null
    teamOption: AsyncSelectOption | null
    photo: string
    nationalities: string
    summonerIds: string[]
    summonerOptions: AsyncSelectOption[]
    socialLinks: Array<{ platform: string; link: string }>
}

const SOURCE_OPTIONS = [
    { value: 'manual', label: 'Manual' },
    { value: 'fandom', label: 'Leaguepedia' },
    { value: 'all', label: 'All players' },
]

const ACCOUNT_OPTIONS = [
    { value: 'with', label: 'With accounts' },
    { value: 'without', label: 'Without accounts' },
]

const ROLE_OPTIONS = ['TOP', 'JUNGLE', 'MID', 'BOT', 'SUPPORT', 'COACH', 'ANALYST', 'MANAGER', 'OWNER', 'STREAMER', 'CASTER', 'SUBSTITUTE']
const SOCIAL_PLATFORM_OPTIONS = [
    'TWITCH',
    'TWITTER',
    'INSTAGRAM',
    'FACEBOOK',
    'YOUTUBE',
    'DISCORD',
    'LEAGUEPEDIA',
    'REDDIT',
    'BLUESKY',
    'KICK',
    'THREADS',
    'LINKEDIN',
    'WEIBO',
    'TIKTOK',
    'WEBSITE',
    'SOOP',
    'CHZZK',
    'STREAM',
]

function createEmptyFormState(): PlayerFormState {
    return {
        rosterName: '',
        realName: '',
        role: '',
        birthdate: '',
        teamId: null,
        teamOption: null,
        photo: '',
        nationalities: '',
        summonerIds: [],
        summonerOptions: [],
        socialLinks: [{ platform: '', link: '' }],
    }
}

function mapPlayerToFormState(player: ManualPlayer): PlayerFormState {
    return {
        rosterName: player.rosterName,
        realName: player.realName ?? '',
        role: player.role ?? '',
        birthdate: player.birthdate ?? '',
        teamId: player.team ? String(player.team.id) : null,
        teamOption: player.team
            ? {
                  value: String(player.team.id),
                  label: player.team.name,
                  imageUrl: getTeamLogo(player.team.logo),
              }
            : null,
        photo: player.photo ?? '',
        nationalities: player.nationalities.map((entry) => entry.countryCode).join(', '),
        summonerIds: player.summoners.map((entry) => entry.id),
        summonerOptions: player.summoners.map((entry) => ({
            value: entry.id,
            label: `${entry.gameName}#${entry.tagLine}`,
            subtitle: entry.region,
        })),
        socialLinks:
            player.socialLinks.length > 0
                ? player.socialLinks.map((entry) => ({ platform: entry.platform, link: entry.link }))
                : [{ platform: '', link: '' }],
    }
}

export function DashboardPlayersPage() {
    const [search, setSearch] = useState('')
    const [debouncedSearch] = useDebounce(search, 350)
    const [isEditorOpen, setIsEditorOpen] = useState(false)
    const [isMergeOpen, setIsMergeOpen] = useState(false)
    const [editingPlayer, setEditingPlayer] = useState<ManualPlayer | null>(null)
    const [form, setForm] = useState<PlayerFormState>(createEmptyFormState)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [actionError, setActionError] = useState('')
    const [mergeTargetId, setMergeTargetId] = useState<string | null>(null)
    const [mergeTargetOption, setMergeTargetOption] = useState<AsyncSelectOption | null>(null)
    const fileInputRef = useRef<HTMLInputElement | null>(null)
    const [sourceFilter, setSourceFilter] = useState<'manual' | 'fandom' | 'all'>('manual')
    const [accountsFilter, setAccountsFilter] = useState<'' | 'with' | 'without'>('')
    const [page, setPage] = useFilteredPage(debouncedSearch, sourceFilter, accountsFilter)

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['dashboard-manual-players', page, debouncedSearch, sourceFilter, accountsFilter],
        queryFn: () =>
            adminApi.getManualPlayers({
                page,
                limit: 20,
                search: debouncedSearch || undefined,
                source: sourceFilter,
                accounts: accountsFilter || undefined,
            }),
        placeholderData: keepPreviousData,
    })

    const players: ManualPlayer[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(error, 'Failed to load players') : null
    const total = data?.pagination?.total ?? 0
    const totalPages = data?.pagination?.totalPages ?? 1

    const resetForm = useCallback(() => {
        setEditingPlayer(null)
        setForm(createEmptyFormState())
        setIsEditorOpen(false)
        setActionError('')
    }, [])

    const openCreateModal = useCallback(() => {
        setEditingPlayer(null)
        setForm(createEmptyFormState())
        setActionError('')
        setIsEditorOpen(true)
    }, [])

    const openEditModal = useCallback((player: ManualPlayer) => {
        setEditingPlayer(player)
        setForm(mapPlayerToFormState(player))
        setActionError('')
        setIsEditorOpen(true)
    }, [])

    const openMergeModal = useCallback((player: ManualPlayer) => {
        setEditingPlayer(player)
        setMergeTargetId(null)
        setMergeTargetOption(null)
        setActionError('')
        setIsMergeOpen(true)
    }, [])

    const closeMergeModal = useCallback(() => {
        setIsMergeOpen(false)
        setEditingPlayer(null)
        setMergeTargetId(null)
        setMergeTargetOption(null)
        setActionError('')
    }, [])

    const setField = useCallback(<K extends keyof PlayerFormState>(key: K, value: PlayerFormState[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }))
    }, [])

    const savePlayer = useCallback(async () => {
        if (!form.rosterName.trim()) return

        setIsSubmitting(true)
        setActionError('')

        try {
            const payload = {
                rosterName: form.rosterName.trim(),
                realName: form.realName.trim() || null,
                role: form.role.trim() || null,
                birthdate: form.birthdate || null,
                teamId: form.teamId ? Number(form.teamId) : null,
                photo: form.photo.trim() || null,
                nationalities: form.nationalities
                    .split(',')
                    .map((value) => value.trim().toUpperCase())
                    .filter(Boolean),
                summonerIds: form.summonerIds,
                socialLinks: form.socialLinks
                    .map((entry) => ({
                        platform: entry.platform.trim().toUpperCase(),
                        link: entry.link.trim(),
                    }))
                    .filter((entry) => entry.platform && entry.link),
            }

            if (editingPlayer) {
                await adminApi.updateManualPlayer(editingPlayer.id, payload)
            } else {
                await adminApi.createManualPlayer(payload)
            }

            resetForm()
            await refetch()
        } catch (error) {
            setActionError(getErrorMessage(error, 'Failed to save player'))
        } finally {
            setIsSubmitting(false)
        }
    }, [editingPlayer, form, refetch, resetForm])

    const deletePlayer = useCallback(
        async (player: ManualPlayer) => {
            const ok = window.confirm(`Delete manual player "${player.rosterName}"?`)
            if (!ok) return

            setActionError('')
            try {
                await adminApi.deleteManualPlayer(player.id)
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to delete player'))
            }
        },
        [refetch],
    )

    const toggleWomenLeague = useCallback(
        async (player: ManualPlayer) => {
            setActionError('')
            try {
                await adminApi.setPlayerWomenLeague(player.id, !player.womenLeague)
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to update player'))
            }
        },
        [refetch],
    )

    const mergePlayer = useCallback(async () => {
        if (!editingPlayer || !mergeTargetId) return

        setIsSubmitting(true)
        setActionError('')
        try {
            await adminApi.mergeManualPlayer(editingPlayer.id, Number(mergeTargetId))
            closeMergeModal()
            await refetch()
        } catch (error) {
            setActionError(getErrorMessage(error, 'Failed to merge player'))
        } finally {
            setIsSubmitting(false)
        }
    }, [closeMergeModal, editingPlayer, mergeTargetId, refetch])

    const handleUploadClick = useCallback(() => {
        fileInputRef.current?.click()
    }, [])

    const handleFileChange = useCallback(
        async (event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0]
            if (!file) return

            setIsUploading(true)
            setActionError('')
            try {
                const result = await adminApi.uploadPlayerImage(file)
                setField('photo', result.url)
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to upload image'))
            } finally {
                event.target.value = ''
                setIsUploading(false)
            }
        },
        [setField],
    )

    return (
        <PageContent
            title="Players"
            subtitle="Manage manual players, browse Leaguepedia records, and merge manual players into them when automation catches up"
        >
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <input
                            type="text"
                            placeholder="Search player..."
                            className={`${dashboardInputClass} md:w-80`}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <AsyncSelect
                            queryKey="dashboard-player-source"
                            placeholder="Manual"
                            value={sourceFilter}
                            selectedOptions={SOURCE_OPTIONS.filter((option) => option.value === sourceFilter)}
                            onChange={(value) => setSourceFilter((typeof value === 'string' ? value : 'manual') as typeof sourceFilter)}
                            className="md:w-44"
                            loadOptions={async () => ({ data: SOURCE_OPTIONS })}
                        />
                        <AsyncSelect
                            queryKey="dashboard-player-accounts"
                            placeholder="Any accounts"
                            value={accountsFilter || null}
                            selectedOptions={ACCOUNT_OPTIONS.filter((option) => option.value === accountsFilter)}
                            onChange={(value) => setAccountsFilter((typeof value === 'string' ? value : '') as typeof accountsFilter)}
                            className="md:w-48"
                            loadOptions={async () => ({ data: ACCOUNT_OPTIONS })}
                        />
                        <a
                            href={adminApi.exportPlayersUrl({
                                search: debouncedSearch || undefined,
                                source: sourceFilter,
                                accounts: accountsFilter || undefined,
                            })}
                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                        >
                            <Download className="h-4 w-4" />
                            Excel
                        </a>
                        <Button className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white" onClick={openCreateModal}>
                            <Plus className="h-4 w-4" />
                            Add Player
                        </Button>
                    </div>
                    <span className="text-sm text-white/50">{total} players</span>
                </div>

                {!isEditorOpen && !isMergeOpen && <DashboardError message={actionError} />}
                <DashboardError message={loadError} />

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : players.length === 0 ? (
                    !loadError && <div className="py-12 text-center text-white/50">No players match these filters</div>
                ) : (
                    <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graydark">
                        {players.map((player, index) => (
                            <div
                                key={player.id}
                                className={`flex items-center gap-4 border-b border-white/5 px-4 py-3 last:border-b-0 ${index % 2 ? 'bg-white/[0.02]' : ''}`}
                            >
                                <img
                                    referrerPolicy="no-referrer"
                                    src={getPlayerImage(player.photo)}
                                    alt={player.rosterName}
                                    className="h-12 w-12 rounded-xl object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="truncate text-sm font-bold text-white">{player.rosterName}</span>
                                        <span className="rounded-md bg-brand-500/15 px-2 py-1 text-3xs font-black uppercase tracking-[0.14em] text-brand-500">
                                            {player.source === 'manual' ? 'manual' : 'leaguepedia'}
                                        </span>
                                    </div>
                                    <div className="truncate text-xs text-white/45">
                                        {player.realName || 'No real name'} • {player.slug}
                                        {player.team ? ` • ${player.team.name}` : ''}
                                    </div>
                                    <div className="truncate text-xs text-white/35">
                                        {player.summoners.length} summoner{player.summoners.length === 1 ? '' : 's'}
                                        {player.nationalities.length > 0
                                            ? ` • ${player.nationalities.map((entry) => entry.countryCode).join(', ')}`
                                            : ''}
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                    <button
                                        type="button"
                                        aria-pressed={!!player.womenLeague}
                                        title="Women's league player"
                                        onClick={() => toggleWomenLeague(player)}
                                        className={
                                            player.womenLeague
                                                ? 'inline-flex h-10 items-center gap-2 rounded-xl border border-brand-500/20 bg-brand-500/10 px-3 text-sm font-semibold text-brand-500 transition-colors hover:bg-brand-500/15'
                                                : `inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/40 transition-colors hover:text-white ${dashboardInsetCardClass}`
                                        }
                                    >
                                        <Venus className="h-4 w-4" />
                                        Women
                                    </button>
                                    {player.source === 'manual' ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(player)}
                                                className={`inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white ${dashboardInsetCardClass}`}
                                            >
                                                <Pencil className="h-4 w-4" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openMergeModal(player)}
                                                className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-500/20 bg-brand-500/10 px-3 text-sm font-semibold text-brand-500 transition-colors hover:bg-brand-500/15"
                                            >
                                                <GitMerge className="h-4 w-4" />
                                                Merge
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => deletePlayer(player)}
                                                className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/15"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                                Delete
                                            </button>
                                        </>
                                    ) : (
                                        <a
                                            href={`/player/${player.slug}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white ${dashboardInsetCardClass}`}
                                        >
                                            <ExternalLink className="h-4 w-4" />
                                            Open
                                        </a>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </DashboardSection>

            <DashboardModal
                isOpen={isEditorOpen}
                onClose={resetForm}
                title={editingPlayer ? 'Edit Manual Player' : 'Add Manual Player'}
                description="Manual players are edited here. Leaguepedia records are read-only."
                size="xl"
                footer={
                    <>
                        <Button variant="ghost" className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60" onClick={resetForm}>
                            Cancel
                        </Button>
                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            type="submit"
                            form="manual-player-form"
                            isPending={isSubmitting}
                        >
                            {isSubmitting ? 'Saving...' : editingPlayer ? 'Save Changes' : 'Create Player'}
                        </Button>
                    </>
                }
            >
                <form
                    id="manual-player-form"
                    className="space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault()
                        // savePlayer reports its own failures through actionError.
                        void savePlayer()
                    }}
                >
                    <div className="grid gap-4 lg:grid-cols-2">
                        <div className="space-y-2">
                            <label className={dashboardLabelClass}>Roster Name</label>
                            <input
                                required
                                className={dashboardInputClass}
                                value={form.rosterName}
                                onChange={(e) => setField('rosterName', e.target.value)}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={dashboardLabelClass}>Real Name</label>
                            <input
                                className={dashboardInputClass}
                                value={form.realName}
                                onChange={(e) => setField('realName', e.target.value)}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={dashboardLabelClass}>Role</label>
                            <AsyncSelect
                                queryKey="dashboard-manual-player-role"
                                placeholder="Select role"
                                value={form.role || null}
                                selectedOptions={form.role ? [{ value: form.role, label: form.role }] : []}
                                onChange={(value) => setField('role', typeof value === 'string' ? value : '')}
                                loadOptions={async ({ search }) => {
                                    const filtered = ROLE_OPTIONS.filter((role) => role.toLowerCase().includes(search.toLowerCase())).map(
                                        (role) => ({ value: role, label: role }),
                                    )
                                    return filtered
                                }}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={dashboardLabelClass}>Birthdate</label>
                            <input
                                type="date"
                                className={dashboardInputClass}
                                value={form.birthdate}
                                onChange={(e) => setField('birthdate', e.target.value)}
                            />
                        </div>
                    </div>

                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
                        <div className="space-y-2">
                            <label className={dashboardLabelClass}>Team</label>
                            <AsyncSelect
                                queryKey="dashboard-manual-player-team"
                                placeholder="Search team..."
                                value={form.teamId}
                                selectedOptions={form.teamOption ? [form.teamOption] : []}
                                onChange={(value, option) => {
                                    setField('teamId', typeof value === 'string' ? value : null)
                                    setField('teamOption', !Array.isArray(option) ? (option ?? null) : null)
                                }}
                                loadOptions={async ({ search: term, page, limit }) => {
                                    const result = await api.teams({ search: term || undefined, page, limit })
                                    return {
                                        data: (result?.data ?? []).map((team: any) => ({
                                            value: String(team.id),
                                            label: team.name,
                                            imageUrl: getTeamLogo(team.logo),
                                        })),
                                        meta: {
                                            page: result?.pagination?.page ?? page,
                                            hasNextPage: (result?.pagination?.page ?? page) < (result?.pagination?.totalPages ?? page),
                                        },
                                    }
                                }}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={dashboardLabelClass}>Photo</label>
                            <div className={`${dashboardInsetCardClass} flex items-center gap-3 p-3`}>
                                <img src={getPlayerImage(form.photo || null)} alt="Preview" className="h-14 w-14 rounded-xl object-cover" />
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={handleUploadClick}
                                            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/5 bg-pb-graymid px-3 text-sm font-semibold text-white/70 transition-colors hover:text-white"
                                        >
                                            <Upload className="h-4 w-4" />
                                            {isUploading ? 'Uploading...' : 'Upload'}
                                        </button>
                                        {form.photo && (
                                            <button
                                                type="button"
                                                onClick={() => setField('photo', '')}
                                                className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 text-sm font-semibold text-red-300 transition-colors hover:bg-red-500/15"
                                            >
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Summoners</label>
                        <AsyncSelect
                            queryKey="dashboard-manual-player-summoners"
                            placeholder="Search summoners..."
                            value={form.summonerIds}
                            multiple
                            selectedOptions={form.summonerOptions}
                            onChange={(value, option) => {
                                setField('summonerIds', Array.isArray(value) ? value : [])
                                setField('summonerOptions', Array.isArray(option) ? option : [])
                            }}
                            loadOptions={async ({ search: term, page, limit }) => {
                                const result = await adminApi.getSummoners({ page, limit, search: term || undefined })
                                return {
                                    data: (result?.data ?? []).map((summoner: any) => ({
                                        value: summoner.id,
                                        label: `${summoner.gameName}#${summoner.tagLine}`,
                                        subtitle: summoner.player ? `Assigned to ${summoner.player.rosterName}` : summoner.region,
                                    })),
                                    meta: {
                                        page: result?.pagination?.page ?? page,
                                        hasNextPage: (result?.pagination?.page ?? page) < (result?.pagination?.totalPages ?? page),
                                    },
                                }
                            }}
                        />
                        <p className={dashboardHelperClass}>Selecting a summoner here reassigns it to this manual player.</p>
                    </div>

                    <div className="space-y-2">
                        <label className={dashboardLabelClass}>Nationalities</label>
                        <AsyncSelect
                            queryKey="dashboard-manual-player-nationalities"
                            placeholder="Select nationalities"
                            value={form.nationalities
                                .split(',')
                                .map((value) => value.trim())
                                .filter(Boolean)}
                            multiple
                            selectedOptions={form.nationalities
                                .split(',')
                                .map((value) => value.trim())
                                .filter(Boolean)
                                .map((code) => ({ value: code, label: code }))}
                            onChange={(value) => {
                                const next = Array.isArray(value) ? value : value ? [value] : []
                                setField('nationalities', next.join(', '))
                            }}
                            loadOptions={async ({ search, page, limit }) => {
                                const result = await api.countries({ search, page, limit })
                                return result.data
                                    ? {
                                          ...result,
                                          data: result.data.map((country: any) => ({
                                              value: country.code,
                                              label: country.name,
                                              subtitle: country.code,
                                              imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
                                          })),
                                      }
                                    : (result as any[]).map((country: any) => ({
                                          value: country.code,
                                          label: country.name,
                                          subtitle: country.code,
                                          imageUrl: `https://flagcdn.com/w40/${country.code.toLowerCase()}.png`,
                                      }))
                            }}
                        />
                    </div>

                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <label className={dashboardLabelClass}>Social Links</label>
                            <button
                                type="button"
                                onClick={() => setField('socialLinks', [...form.socialLinks, { platform: '', link: '' }])}
                                className="text-xs font-semibold text-brand-500"
                            >
                                Add Link
                            </button>
                        </div>
                        <div className="space-y-2">
                            {form.socialLinks.map((entry, index) => (
                                <div key={index} className="grid gap-2 lg:grid-cols-[180px_minmax(0,1fr)_auto]">
                                    <select
                                        required={entry.link.trim() !== ''}
                                        className={dashboardInputClass}
                                        value={entry.platform}
                                        onChange={(e) => {
                                            const next = [...form.socialLinks]
                                            next[index] = { ...entry, platform: e.target.value }
                                            setField('socialLinks', next)
                                        }}
                                    >
                                        <option value="">Select platform</option>
                                        {SOCIAL_PLATFORM_OPTIONS.map((platform) => (
                                            <option key={platform} value={platform}>
                                                {platform}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        required={entry.platform !== ''}
                                        type="url"
                                        className={dashboardInputClass}
                                        placeholder="https://..."
                                        value={entry.link}
                                        onChange={(e) => {
                                            const next = [...form.socialLinks]
                                            next[index] = { ...entry, link: e.target.value }
                                            setField('socialLinks', next)
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setField(
                                                'socialLinks',
                                                form.socialLinks.filter((_, itemIndex) => itemIndex !== index),
                                            )
                                        }
                                        className="inline-flex h-10 items-center justify-center rounded-xl border border-white/5 bg-pb-graydark px-3 text-sm font-semibold text-white/60 transition-colors hover:text-white"
                                    >
                                        Remove
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <DashboardError message={actionError} />
                </form>
            </DashboardModal>

            <DashboardModal
                isOpen={isMergeOpen}
                onClose={closeMergeModal}
                title="Merge into Fandom Player"
                description="Moves summoners to the fandom player and deletes the manual record. The fandom player keeps its own slug and fandom data."
                size="md"
                footer={
                    <>
                        <Button
                            variant="ghost"
                            className="h-10 rounded-xl px-4 text-sm font-semibold text-white/60"
                            onClick={closeMergeModal}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            isPending={isSubmitting}
                            onClick={mergePlayer}
                        >
                            {isSubmitting ? 'Merging...' : 'Merge'}
                        </Button>
                    </>
                }
            >
                <div className="space-y-2">
                    <label className={dashboardLabelClass}>Fandom Player</label>
                    <AsyncSelect
                        queryKey="dashboard-manual-player-merge-target"
                        placeholder="Find fandom player..."
                        value={mergeTargetId}
                        selectedOptions={mergeTargetOption ? [mergeTargetOption] : []}
                        onChange={(value, option) => {
                            setMergeTargetId(typeof value === 'string' ? value : null)
                            setMergeTargetOption(!Array.isArray(option) ? (option ?? null) : null)
                        }}
                        loadOptions={async ({ search: term }) => {
                            const result = await adminApi.searchPlayersBySource(term, 'fandom')
                            return (result ?? []).map((player: any) => ({
                                value: String(player.id),
                                label: player.rosterName,
                                subtitle: player.team?.name ?? player.slug,
                                imageUrl: getPlayerImage(player.photo),
                            }))
                        }}
                    />
                </div>

                <DashboardError message={actionError} />
            </DashboardModal>
        </PageContent>
    )
}
