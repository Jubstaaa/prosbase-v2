import { useState, useCallback } from 'react'
import { Button } from '@heroui/react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { useDebounce } from 'use-debounce'
import { Check, Download, Plus } from 'lucide-react'
import { SUMMONER_REGIONS } from '@prosbase/types'
import { adminApi, getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { getLatestVersion, getProfileIconUrl } from '@/lib/ddragon.ts'
import { RatingCell } from '@/pages/dashboard/rating-cell.tsx'
import { getPlayerImage } from '@/lib/utils.ts'
import { useFilteredPage } from '@/pages/dashboard/use-filtered-page.ts'
import {
    DashboardError,
    DashboardModal,
    DashboardSection,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { AsyncSelect } from '@/components/async-select.tsx'
import { VirtualList } from '@/components/virtual-list.tsx'
import { Pagination } from '@/pages/dashboard/pagination.tsx'

interface Summoner {
    id: string
    gameName: string
    tagLine: string
    profileIcon?: number | null
    summonerLevel?: number | null
    region: string
    rank: string | null
    leaguePoints: number
    wins?: number | null
    losses?: number | null
    player: { id: number; rosterName: string; photo: string } | null
}

interface Player {
    id: number
    rosterName: string
    photo: string | null
    slug: string
    team: { name: string; logo: string } | null
}

interface FetchedSummoner {
    puuid: string
    gameName: string
    tagLine: string
    profileIcon: number
    summonerLevel: number
    region: string
    rank: string | null
    leaguePoints: number
    wins: number
    losses: number
}

async function loadRegionOptions({ search }: { search: string }) {
    const normalized = search.trim().toLowerCase()

    return {
        data: SUMMONER_REGIONS.filter((entry) => `${entry.code} ${entry.name}`.toLowerCase().includes(normalized)).map((entry) => ({
            value: entry.code,
            label: entry.code,
            subtitle: entry.name,
        })),
    }
}

export function DashboardAssignPage() {
    const { data: ddragonVersion } = useQuery({
        queryKey: ['ddragon-version'],
        queryFn: getLatestVersion,
        staleTime: Infinity,
    })
    const [showUnassigned, setShowUnassigned] = useState(false)
    const [searchSummoner, setSearchSummoner] = useState('')
    const [debouncedSearchSummoner] = useDebounce(searchSummoner, 350)

    const [selectedSummoner, setSelectedSummoner] = useState<Summoner | null>(null)
    const [selectedPlayerLabel, setSelectedPlayerLabel] = useState('')

    const [isAddModalOpen, setIsAddModalOpen] = useState(false)
    const [gameName, setGameName] = useState('')
    const [tagLine, setTagLine] = useState('')
    const [region, setRegion] = useState('')
    const [isFetching, setIsFetching] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [fetchedData, setFetchedData] = useState<FetchedSummoner | null>(null)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [actionError, setActionError] = useState('')
    const [regionFilter, setRegionFilter] = useState('')
    const [page, setPage] = useFilteredPage(debouncedSearchSummoner, showUnassigned, regionFilter)

    const {
        data,
        isLoading,
        isError,
        error: loadFailure,
        refetch,
    } = useQuery({
        queryKey: ['dashboard-summoners', page, debouncedSearchSummoner, showUnassigned, regionFilter],
        queryFn: () =>
            adminApi.getSummoners({
                page,
                limit: 20,
                unassigned: showUnassigned,
                region: regionFilter || undefined,
                search: debouncedSearchSummoner || undefined,
            }),
        placeholderData: keepPreviousData,
    })

    const summoners: Summoner[] = data?.data ?? []
    const loadError = isError ? getErrorMessage(loadFailure, 'Failed to load summoners') : null
    const total = data?.pagination?.total ?? 0
    const totalPages = data?.pagination?.totalPages ?? 1

    const closeAssignModal = useCallback(() => {
        setSelectedSummoner(null)
        setSelectedPlayerLabel('')
        setActionError('')
    }, [])

    const resetAddModal = useCallback(() => {
        setIsAddModalOpen(false)
        setGameName('')
        setTagLine('')
        setRegion('')
        setFetchedData(null)
        setError('')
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
                await adminApi.assignPlayer(selectedSummoner.id, playerId)
                closeAssignModal()
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to assign player'))
            }
        },
        [selectedSummoner, closeAssignModal, refetch],
    )

    const handleUnassign = useCallback(
        async (summoner: Summoner) => {
            setActionError('')
            try {
                await adminApi.assignPlayer(summoner.id, null)
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to unassign player'))
            }
        },
        [refetch],
    )

    const handleDelete = useCallback(
        async (summoner: Summoner) => {
            const ok = window.confirm(`Delete ${summoner.gameName}#${summoner.tagLine} from database?`)
            if (!ok) return

            setActionError('')
            try {
                await adminApi.deleteSummoner(summoner.id)
                await refetch()
            } catch (error) {
                setActionError(getErrorMessage(error, 'Failed to delete summoner'))
            }
        },
        [refetch],
    )

    const handleFetch = useCallback(async () => {
        if (!gameName || !tagLine || !region) return

        setError('')
        setSuccess('')
        setFetchedData(null)
        setIsFetching(true)

        try {
            setFetchedData(await adminApi.fetchSummoner({ gameName, tagLine, region }))
        } catch (error) {
            setError(getErrorMessage(error, 'Failed to fetch summoner'))
        } finally {
            setIsFetching(false)
        }
    }, [gameName, tagLine, region])

    const handleSave = useCallback(async () => {
        if (!fetchedData) return

        setError('')
        setSuccess('')
        setIsSaving(true)

        try {
            await adminApi.createSummoner(fetchedData)
            resetAddModal()
            setSuccess(`Summoner "${fetchedData.gameName}#${fetchedData.tagLine}" added successfully!`)
            await refetch()
        } catch (error) {
            setError(getErrorMessage(error, 'Failed to save summoner'))
        } finally {
            setIsSaving(false)
        }
    }, [fetchedData, refetch, resetAddModal])

    return (
        <PageContent title="Summoners" subtitle="Add, assign, reassign, and manage summoners from one place">
            <DashboardSection>
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <input
                            type="text"
                            placeholder="Search summoner..."
                            className={`${dashboardInputClass} md:w-72`}
                            value={searchSummoner}
                            onChange={(e) => setSearchSummoner(e.target.value)}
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
                            queryKey="dashboard-summoner-regions"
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

                        <Button className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white" onClick={openAddModal}>
                            <Plus className="h-4 w-4" />
                            Add Summoner
                        </Button>
                    </div>
                    <span className="text-sm text-white/50">{total} summoners</span>
                </div>

                {!selectedSummoner && <DashboardError message={actionError} />}
                <DashboardError message={loadError} />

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
                                    <div
                                        key={summoner.id}
                                        className={`grid min-h-[58px] grid-cols-[minmax(0,1.6fr)_100px_180px_minmax(0,1.1fr)_260px] items-center border-b border-white/5 px-4 last:border-0 ${index % 2 !== 0 ? 'bg-white/[0.02]' : ''}`}
                                    >
                                        <div className="min-w-0 py-2.5">
                                            <span className="text-sm font-bold">{summoner.gameName}</span>
                                            <span className="text-sm text-white/40">#{summoner.tagLine}</span>
                                        </div>
                                        <div className="px-4 py-2.5 text-xs font-bold text-white/60">{summoner.region}</div>
                                        <div className="px-4 py-2.5">
                                            {summoner.rank ? (
                                                <RatingCell rank={summoner.rank} leaguePoints={summoner.leaguePoints ?? 0} />
                                            ) : (
                                                <span className="text-sm text-white/40">Unranked</span>
                                            )}
                                        </div>
                                        <div className="min-w-0 px-4 py-2.5">
                                            {summoner.player ? (
                                                <div className="flex items-center gap-2">
                                                    <img
                                                        referrerPolicy="no-referrer"
                                                        src={getPlayerImage(summoner.player.photo)}
                                                        alt={summoner.player.rosterName}
                                                        className="h-7 w-7 rounded-md object-cover"
                                                    />
                                                    <span className="truncate text-sm font-bold text-brand-500">
                                                        {summoner.player.rosterName}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-white/30">&mdash;</span>
                                            )}
                                        </div>
                                        <div className="flex gap-2 px-4 py-2.5">
                                            <Button
                                                size="sm"
                                                onClick={() => {
                                                    setSelectedSummoner(summoner)
                                                    setSelectedPlayerLabel(summoner.player?.rosterName ?? '')
                                                }}
                                                className="h-9 rounded-xl bg-brand-500/15 px-3 text-xs font-bold text-brand-500"
                                            >
                                                {summoner.player ? 'Reassign' : 'Assign'}
                                            </Button>
                                            {summoner.player ? (
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleUnassign(summoner)}
                                                    className="h-9 rounded-xl bg-red-500/15 px-3 text-xs font-bold text-red-400"
                                                >
                                                    Unassign
                                                </Button>
                                            ) : null}
                                            <Button
                                                size="sm"
                                                onClick={() => handleDelete(summoner)}
                                                className="h-9 rounded-xl bg-white/10 px-3 text-xs font-bold text-white/75"
                                            >
                                                Delete
                                            </Button>
                                        </div>
                                    </div>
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
                    queryKey="dashboard-assign-player-select"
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
                            data: players.map((player: Player) => ({
                                value: String(player.id),
                                label: player.rosterName,
                                subtitle: player.team?.name ?? player.slug,
                                imageUrl: getPlayerImage(player.photo),
                            })),
                        }
                    }}
                    renderValue={() => selectedPlayerLabel || 'Select player'}
                />
                <DashboardError message={actionError} />
            </DashboardModal>

            <DashboardModal
                isOpen={isAddModalOpen}
                onClose={resetAddModal}
                size="md"
                title="Add Summoner"
                description="Fetch from Riot API and save the summoner to the database."
                footer={
                    fetchedData ? (
                        <>
                            <Button
                                onClick={resetAddModal}
                                variant="ghost"
                                className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleSave}
                                isDisabled={isSaving}
                                className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            >
                                {isSaving ? 'Saving...' : 'Save to Database'}
                            </Button>
                        </>
                    ) : (
                        <Button
                            onClick={handleFetch}
                            isDisabled={isFetching || !gameName || !tagLine || !region}
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                        >
                            {isFetching ? 'Fetching...' : 'Fetch from Riot'}
                        </Button>
                    )
                }
            >
                {!fetchedData ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <div className="md:col-span-2">
                            <label className={dashboardLabelClass}>Game Name</label>
                            <input
                                type="text"
                                placeholder="Hide on bush"
                                className={dashboardInputClass}
                                value={gameName}
                                onChange={(e) => setGameName(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className={dashboardLabelClass}>Tag</label>
                            <input
                                type="text"
                                placeholder="KR1"
                                className={dashboardInputClass}
                                value={tagLine}
                                onChange={(e) => setTagLine(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className={dashboardLabelClass}>Region</label>
                            <AsyncSelect
                                queryKey="dashboard-summoner-regions"
                                placeholder="Select region"
                                value={region || null}
                                onChange={(value) => setRegion(typeof value === 'string' ? value : '')}
                                loadOptions={loadRegionOptions}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="flex items-center gap-4">
                            <img
                                referrerPolicy="no-referrer"
                                src={getProfileIconUrl(fetchedData.profileIcon, ddragonVersion)}
                                alt="Profile Icon"
                                className="w-16 h-16 rounded-lg"
                            />
                            <div>
                                <div className="text-lg font-bold">
                                    {fetchedData.gameName}
                                    <span className="text-white/40">#{fetchedData.tagLine}</span>
                                </div>
                                <div className="text-sm text-white/50">
                                    {fetchedData.region} • Level {fetchedData.summonerLevel}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                            <div className={`p-3 ${dashboardInsetCardClass}`}>
                                <div className="text-white/50">Rank</div>
                                <div className="font-bold">{fetchedData.rank ?? 'Unranked'}</div>
                            </div>
                            <div className={`p-3 ${dashboardInsetCardClass}`}>
                                <div className="text-white/50">LP</div>
                                <div className="font-bold">{fetchedData.leaguePoints}</div>
                            </div>
                            <div className={`p-3 ${dashboardInsetCardClass}`}>
                                <div className="text-white/50">Wins</div>
                                <div className="font-bold text-green-400">{fetchedData.wins}</div>
                            </div>
                            <div className={`p-3 ${dashboardInsetCardClass}`}>
                                <div className="text-white/50">Losses</div>
                                <div className="font-bold text-red-400">{fetchedData.losses}</div>
                            </div>
                        </div>
                    </div>
                )}

                {error ? <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-400">{error}</div> : null}
            </DashboardModal>
        </PageContent>
    )
}
