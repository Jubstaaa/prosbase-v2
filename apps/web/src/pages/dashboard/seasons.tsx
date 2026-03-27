import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { adminApi } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'

const REGIONS = ['EUW', 'KR', 'NA', 'TR', 'EUNE', 'BR', 'LAN', 'LAS', 'OCE', 'RU', 'JP', 'PH', 'SG', 'TH', 'TW', 'VN', 'ME']

export function DashboardSeasonsPage() {
    const queryClient = useQueryClient()
    const [seasonName, setSeasonName] = useState('')
    const [seasonOrder, setSeasonOrder] = useState('')
    const [splitDrafts, setSplitDrafts] = useState<Record<number, { name: string; order: string }>>({})

    const { data: seasons = [], isLoading } = useQuery({
        queryKey: ['dashboard-seasons'],
        queryFn: adminApi.getSeasons,
    })

    const invalidate = () => queryClient.invalidateQueries({ queryKey: ['dashboard-seasons'] })

    const createSeason = useMutation({
        mutationFn: adminApi.createSeason,
        onSuccess: async () => {
            setSeasonName('')
            setSeasonOrder('')
            await invalidate()
        },
    })

    const createSplit = useMutation({
        mutationFn: adminApi.createSplit,
        onSuccess: invalidate,
    })

    const setCurrentSplit = useMutation({
        mutationFn: adminApi.setCurrentSplit,
        onSuccess: invalidate,
    })

    const upsertWindow = useMutation({
        mutationFn: adminApi.upsertSplitRegionWindow,
        onSuccess: invalidate,
    })

    return (
        <PageContent title="Seasons" subtitle="Manage seasons, splits, current split, and region end times for season archiving">
            <div className="max-w-3xl space-y-6">
                <div className="p-6 bg-pb-graymid rounded-xl border border-white/5 space-y-4">
                    <h2 className="font-bold text-white/80">Create Season</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <input
                            type="text"
                            placeholder="Season 2026"
                            className="w-full px-4 py-2.5 bg-pb-graydark rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                            value={seasonName}
                            onChange={(e) => setSeasonName(e.target.value)}
                        />
                        <input
                            type="number"
                            placeholder="1"
                            className="w-full px-4 py-2.5 bg-pb-graydark rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                            value={seasonOrder}
                            onChange={(e) => setSeasonOrder(e.target.value)}
                        />
                    </div>
                    <Button
                        className="bg-brand-500 text-white"
                        isDisabled={!seasonName.trim() || !seasonOrder}
                        onClick={() => createSeason.mutate({ name: seasonName.trim(), order: Number(seasonOrder) })}
                    >
                        Create Season
                    </Button>
                </div>

                {isLoading ? (
                    <div className="text-center py-12 text-white/50">Loading...</div>
                ) : (
                    seasons.map((season: any) => (
                        <div key={season.id} className="p-6 bg-pb-graymid rounded-xl border border-white/5 space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="font-bold text-lg">{season.name}</h2>
                                    <p className="text-sm text-white/45">Order {season.order}</p>
                                </div>
                            </div>

                            <div className="p-4 bg-pb-graydark rounded-xl border border-white/5 space-y-3">
                                <div className="text-sm font-semibold text-white/80">Add Split</div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <input
                                        type="text"
                                        placeholder="Split 1"
                                        className="w-full px-4 py-2.5 bg-pb-graymid rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                                        value={splitDrafts[season.id]?.name ?? ''}
                                        onChange={(e) => setSplitDrafts((prev) => ({
                                            ...prev,
                                            [season.id]: { name: e.target.value, order: prev[season.id]?.order ?? '' },
                                        }))}
                                    />
                                    <input
                                        type="number"
                                        placeholder="1"
                                        className="w-full px-4 py-2.5 bg-pb-graymid rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none"
                                        value={splitDrafts[season.id]?.order ?? ''}
                                        onChange={(e) => setSplitDrafts((prev) => ({
                                            ...prev,
                                            [season.id]: { name: prev[season.id]?.name ?? '', order: e.target.value },
                                        }))}
                                    />
                                    <Button
                                        className="bg-brand-500 text-white"
                                        isDisabled={!splitDrafts[season.id]?.order}
                                        onClick={() => createSplit.mutate({
                                            seasonId: season.id,
                                            name: splitDrafts[season.id]?.name?.trim() || null,
                                            order: Number(splitDrafts[season.id]?.order),
                                        })}
                                    >
                                        Add Split
                                    </Button>
                                </div>
                            </div>

                            <div className="space-y-4">
                                {season.splits?.map((split: any) => (
                                    <div key={split.id} className="p-4 bg-pb-graydark rounded-xl border border-white/5 space-y-4">
                                        <div className="flex items-center justify-between gap-4">
                                            <div>
                                                <div className="font-bold">
                                                    {split.name ?? `Split ${split.order}`}
                                                </div>
                                                <div className="text-xs text-white/45">
                                                    Order {split.order} {split.isCurrent ? '• Current Split' : ''}
                                                </div>
                                            </div>
                                            <Button
                                                size="sm"
                                                className={split.isCurrent ? 'bg-brand-500 text-white' : 'bg-pb-graymid text-white'}
                                                onClick={() => setCurrentSplit.mutate(split.id)}
                                            >
                                                {split.isCurrent ? 'Current' : 'Set Current'}
                                            </Button>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                            {REGIONS.map((region) => {
                                                const existing = split.regionWindows?.find((window: any) => window.regionCode === region)

                                                return (
                                                    <div key={`${split.id}-${region}`} className="p-3 rounded-lg border border-white/5 bg-pb-graymid">
                                                        <div className="text-xs font-bold text-white/60 mb-2">{region}</div>
                                                        <input
                                                            type="datetime-local"
                                                            defaultValue={existing?.endAt ? new Date(existing.endAt).toISOString().slice(0, 16) : ''}
                                                            className="w-full px-3 py-2 bg-pb-graydark rounded-lg border border-white/10 focus:border-brand-500/50 focus:outline-none text-sm"
                                                            onBlur={(e) => upsertWindow.mutate({
                                                                splitId: split.id,
                                                                regionCode: region,
                                                                endAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                                                            })}
                                                        />
                                                        <div className="mt-2 text-[11px] text-white/40">
                                                            {existing?.isArchived ? 'Archived' : existing?.endAt ? 'Pending archive' : 'No end date'}
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </PageContent>
    )
}
