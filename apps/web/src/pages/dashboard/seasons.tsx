import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { ChevronDown, Plus } from 'lucide-react'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import {
    DashboardError,
    DashboardModal,
    DashboardSection,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { cn } from '@/lib/cn.ts'

export function DashboardSeasonsPage() {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [seasonName, setSeasonName] = useState('')
    const [seasonOrder, setSeasonOrder] = useState('')
    const [splitDrafts, setSplitDrafts] = useState<Record<number, { name: string; order: string }>>({})
    const [openSeasonIds, setOpenSeasonIds] = useState<number[]>([])
    const [openSplitIds, setOpenSplitIds] = useState<number[]>([])

    const { data: seasons = [], isLoading, isError, error } = useQuery(adminQueries.seasons())

    const { createSeason, createSplit, setCurrentSplit, upsertWindow } = useSeasonMutations()

    const seasonStats = useMemo(
        () => ({
            seasons: seasons.length,
            splits: seasons.reduce((sum, season) => sum + (season.splits?.length ?? 0), 0),
        }),
        [seasons],
    )

    const closeCreateModal = () => {
        setIsCreateModalOpen(false)
        createSeason.reset()
    }

    const toggleSeason = (seasonId: number) => {
        setOpenSeasonIds((prev) => (prev.includes(seasonId) ? prev.filter((id) => id !== seasonId) : [...prev, seasonId]))
    }

    const toggleSplit = (splitId: number) => {
        setOpenSplitIds((prev) => (prev.includes(splitId) ? prev.filter((id) => id !== splitId) : [...prev, splitId]))
    }

    return (
        <PageContent title="Seasons" subtitle="Manage seasons, splits, current split, and region archive windows">
            <div className="space-y-6">
                <DashboardSection>
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="grid grid-cols-2 gap-3 md:flex md:items-center">
                            <div className={`p-4 ${dashboardInsetCardClass}`}>
                                <div className={dashboardLabelClass}>Seasons</div>
                                <div className="mt-2 text-2xl font-bold text-white">{seasonStats.seasons}</div>
                            </div>
                            <div className={`p-4 ${dashboardInsetCardClass}`}>
                                <div className={dashboardLabelClass}>Splits</div>
                                <div className="mt-2 text-2xl font-bold text-white">{seasonStats.splits}</div>
                            </div>
                        </div>

                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            onPress={() => setIsCreateModalOpen(true)}
                        >
                            <Plus className="h-4 w-4" />
                            Create Season
                        </Button>
                    </div>

                    <DashboardError message={setCurrentSplit.error?.message} />
                    <DashboardError message={upsertWindow.error?.message} />
                    <DashboardError message={isError ? getErrorMessage(error, 'Failed to load seasons') : null} />
                </DashboardSection>

                {isLoading ? (
                    <div className="py-12 text-center text-white/50">Loading...</div>
                ) : (
                    <div className="space-y-4">
                        {seasons.map((season) => {
                            const isOpen = openSeasonIds.includes(season.id)

                            return (
                                <DashboardSection key={season.id} className="space-y-0 overflow-hidden p-0">
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        onClick={() => toggleSeason(season.id)}
                                        className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition-colors hover:bg-white/[0.02]"
                                    >
                                        <div className="min-w-0">
                                            <h2 className="text-lg font-bold text-white">{season.name}</h2>
                                            <p className="text-sm text-white/45">
                                                Order {season.order} · {season.splits?.length ?? 0} splits
                                            </p>
                                        </div>
                                        <ChevronDown className={cn('h-5 w-5 text-white/45 transition-transform', isOpen && 'rotate-180')} />
                                    </button>

                                    {isOpen ? (
                                        <div className="space-y-4 border-t border-white/5 px-5 py-5">
                                            <div className={`space-y-3 p-4 ${dashboardInsetCardClass}`}>
                                                <div className="flex items-center justify-between gap-3">
                                                    <div>
                                                        <div className="text-sm font-semibold text-white">Add Split</div>
                                                        <div className={dashboardHelperClass}>Create a new split under this season.</div>
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                                    <input
                                                        type="text"
                                                        placeholder="Split 1"
                                                        className={dashboardInputClass.replace('bg-pb-graydark', 'bg-pb-graymid')}
                                                        value={splitDrafts[season.id]?.name ?? ''}
                                                        onChange={(e) =>
                                                            setSplitDrafts((prev) => ({
                                                                ...prev,
                                                                [season.id]: { name: e.target.value, order: prev[season.id]?.order ?? '' },
                                                            }))
                                                        }
                                                    />
                                                    <input
                                                        type="number"
                                                        placeholder="1"
                                                        className={dashboardInputClass.replace('bg-pb-graydark', 'bg-pb-graymid')}
                                                        value={splitDrafts[season.id]?.order ?? ''}
                                                        onChange={(e) =>
                                                            setSplitDrafts((prev) => ({
                                                                ...prev,
                                                                [season.id]: { name: prev[season.id]?.name ?? '', order: e.target.value },
                                                            }))
                                                        }
                                                    />
                                                    <Button
                                                        className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                                                        isDisabled={!splitDrafts[season.id]?.order || createSplit.isPending}
                                                        onPress={() =>
                                                            createSplit.mutate({
                                                                seasonId: season.id,
                                                                name: splitDrafts[season.id]?.name?.trim() || null,
                                                                order: Number(splitDrafts[season.id]?.order),
                                                            })
                                                        }
                                                    >
                                                        Add Split
                                                    </Button>
                                                </div>

                                                {createSplit.variables?.seasonId === season.id && (
                                                    <DashboardError message={createSplit.error?.message} />
                                                )}
                                            </div>

                                            <div className="space-y-3">
                                                {season.splits?.map((split) => {
                                                    const splitOpen = openSplitIds.includes(split.id)

                                                    return (
                                                        <div key={split.id} className={`${dashboardInsetCardClass} overflow-hidden`}>
                                                            <div className="flex items-center gap-3 pr-4 transition-colors hover:bg-white/[0.02]">
                                                                <button
                                                                    type="button"
                                                                    aria-expanded={splitOpen}
                                                                    onClick={() => toggleSplit(split.id)}
                                                                    className="flex min-w-0 flex-1 items-center justify-between gap-4 py-4 pl-4 text-left"
                                                                >
                                                                    <div className="min-w-0">
                                                                        <div className="font-bold text-white">
                                                                            {split.name ?? `Split ${split.order}`}
                                                                        </div>
                                                                        <div className="text-xs text-white/45">
                                                                            Order {split.order} {split.isCurrent ? '· Current Split' : ''}
                                                                        </div>
                                                                    </div>
                                                                    <ChevronDown
                                                                        className={cn(
                                                                            'h-4 w-4 shrink-0 text-white/45 transition-transform',
                                                                            splitOpen && 'rotate-180',
                                                                        )}
                                                                    />
                                                                </button>

                                                                <Button
                                                                    size="sm"
                                                                    className={
                                                                        split.isCurrent
                                                                            ? 'h-9 rounded-xl bg-brand-700 text-white'
                                                                            : 'h-9 rounded-xl bg-pb-graymid text-white'
                                                                    }
                                                                    onPress={() => setCurrentSplit.mutate(split.id)}
                                                                >
                                                                    {split.isCurrent ? 'Current' : 'Set Current'}
                                                                </Button>
                                                            </div>

                                                            {splitOpen ? (
                                                                <div className="grid grid-cols-1 gap-3 border-t border-white/5 p-4 md:grid-cols-2 xl:grid-cols-3">
                                                                    {SUMMONER_REGIONS.map(({ code: region }) => {
                                                                        const existing = split.regionWindows?.find(
                                                                            (window) => window.regionCode === region,
                                                                        )

                                                                        return (
                                                                            <div
                                                                                key={`${split.id}-${region}`}
                                                                                className="rounded-xl border border-white/5 bg-pb-graymid p-3"
                                                                            >
                                                                                <div className="mb-2 text-xs font-bold text-white/60">
                                                                                    {region}
                                                                                </div>
                                                                                <input
                                                                                    type="datetime-local"
                                                                                    defaultValue={
                                                                                        existing?.endAt
                                                                                            ? new Date(existing.endAt)
                                                                                                  .toISOString()
                                                                                                  .slice(0, 16)
                                                                                            : ''
                                                                                    }
                                                                                    className={dashboardInputClass}
                                                                                    onBlur={(e) =>
                                                                                        upsertWindow.mutate({
                                                                                            splitId: split.id,
                                                                                            regionCode: region,
                                                                                            endAt: e.target.value
                                                                                                ? new Date(e.target.value).toISOString()
                                                                                                : null,
                                                                                        })
                                                                                    }
                                                                                />
                                                                                <div className="mt-2 text-2xs text-white/40">
                                                                                    {existing?.isArchived
                                                                                        ? 'Archived'
                                                                                        : existing?.endAt
                                                                                          ? 'Pending archive'
                                                                                          : 'No end date'}
                                                                                </div>
                                                                            </div>
                                                                        )
                                                                    })}
                                                                </div>
                                                            ) : null}
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ) : null}
                                </DashboardSection>
                            )
                        })}
                    </div>
                )}
            </div>

            <DashboardModal
                isOpen={isCreateModalOpen}
                onClose={closeCreateModal}
                size="sm"
                title="Create Season"
                description="Add a new season and define its display order."
                footer={
                    <>
                        <Button
                            variant="ghost"
                            className="h-10 rounded-xl bg-pb-graydark px-4 text-sm font-semibold text-white"
                            onPress={closeCreateModal}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            isDisabled={!seasonName.trim() || !seasonOrder || createSeason.isPending}
                            onPress={() =>
                                createSeason.mutate(
                                    { name: seasonName.trim(), order: Number(seasonOrder) },
                                    {
                                        onSuccess: () => {
                                            setSeasonName('')
                                            setSeasonOrder('')
                                            setIsCreateModalOpen(false)
                                        },
                                    },
                                )
                            }
                        >
                            Create Season
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className={dashboardLabelClass} htmlFor="seasons-season-name">
                            Season Name
                        </label>
                        <input
                            id="seasons-season-name"
                            type="text"
                            placeholder="Season 2026"
                            className={dashboardInputClass}
                            value={seasonName}
                            onChange={(e) => setSeasonName(e.target.value)}
                        />
                    </div>

                    <div className="space-y-2">
                        <label className={dashboardLabelClass} htmlFor="seasons-display-order">
                            Display Order
                        </label>
                        <input
                            id="seasons-display-order"
                            type="number"
                            placeholder="1"
                            className={dashboardInputClass}
                            value={seasonOrder}
                            onChange={(e) => setSeasonOrder(e.target.value)}
                        />
                    </div>

                    <DashboardError message={createSeason.error?.message} />
                </div>
            </DashboardModal>
        </PageContent>
    )
}
