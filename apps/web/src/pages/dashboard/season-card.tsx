import { useState } from 'react'
import { Button, Disclosure } from '@heroui/react'
import type { AdminApiResult } from '@/lib/api.ts'
import {
    DashboardError,
    DashboardSection,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
} from '@/components/dashboard-ui.tsx'
import type { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { SeasonSplitRow } from './season-split-row.tsx'

type Season = AdminApiResult<'getSeasons'>[number]
type SeasonMutations = ReturnType<typeof useSeasonMutations>

interface SeasonCardProps {
    season: Season
    mutations: Pick<SeasonMutations, 'createSplit' | 'setCurrentSplit' | 'upsertWindow'>
}

const insetInputClass = dashboardInputClass.replace('bg-pb-graydark', 'bg-pb-graymid')

function AddSplitForm({ seasonId, createSplit }: { seasonId: number; createSplit: SeasonMutations['createSplit'] }) {
    const [name, setName] = useState('')
    const [order, setOrder] = useState('')

    return (
        <div className={`space-y-3 p-4 ${dashboardInsetCardClass}`}>
            <div>
                <div className="text-sm font-semibold text-white">Add Split</div>
                <div className={dashboardHelperClass}>Create a new split under this season.</div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <input
                    type="text"
                    aria-label="Split name"
                    placeholder="Split 1"
                    className={insetInputClass}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                <input
                    type="number"
                    aria-label="Split order"
                    placeholder="1"
                    className={insetInputClass}
                    value={order}
                    onChange={(e) => setOrder(e.target.value)}
                />
                <Button
                    className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                    isDisabled={!order || createSplit.isPending}
                    onPress={() => createSplit.mutate({ seasonId, name: name.trim() || null, order: Number(order) })}
                >
                    Add Split
                </Button>
            </div>

            {createSplit.variables?.seasonId === seasonId && <DashboardError message={createSplit.error?.message} />}
        </div>
    )
}

// A season, collapsed by default: its splits and the form that adds one.
export function SeasonCard({ season, mutations }: SeasonCardProps) {
    return (
        <DashboardSection className="space-y-0 overflow-hidden p-0">
            <Disclosure>
                <Disclosure.Heading>
                    <Disclosure.Trigger className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition-colors hover:bg-white/[0.02]">
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold text-white">{season.name}</h2>
                            <p className="text-sm text-white/45">
                                Order {season.order} · {season.splits?.length ?? 0} splits
                            </p>
                        </div>
                        <Disclosure.Indicator className="h-5 w-5 text-white/45" />
                    </Disclosure.Trigger>
                </Disclosure.Heading>

                <Disclosure.Content>
                    <Disclosure.Body className="space-y-4 border-t border-white/5 px-5 py-5">
                        <AddSplitForm seasonId={season.id} createSplit={mutations.createSplit} />
                        <div className="space-y-3">
                            {season.splits?.map((split) => (
                                <SeasonSplitRow
                                    key={split.id}
                                    split={split}
                                    setCurrentSplit={mutations.setCurrentSplit}
                                    upsertWindow={mutations.upsertWindow}
                                />
                            ))}
                        </div>
                    </Disclosure.Body>
                </Disclosure.Content>
            </Disclosure>
        </DashboardSection>
    )
}
