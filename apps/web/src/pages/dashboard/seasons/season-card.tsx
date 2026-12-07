import { ChevronDown } from 'lucide-react'
import { useState } from 'react'

import type { AdminApiResult } from '@/lib/admin-api.ts'
import type { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { Button } from '@/components/ui/button.tsx'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible.tsx'
import {
    DashboardError,
    dashboardHelperClass,
    dashboardInputClass,
    dashboardInsetCardClass,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'

import { SeasonSplitRow } from './season-split-row.tsx'

type Season = AdminApiResult<'getSeasons'>[number]
interface SeasonCardProps {
    mutations: Pick<
        SeasonMutations,
        'createSplit' | 'setCurrentSplit' | 'upsertWindow'
    >
    season: Season
}

type SeasonMutations = ReturnType<typeof useSeasonMutations>

const insetInputClass = dashboardInputClass.replace(
    'bg-pb-graydark',
    'bg-pb-graymid'
)

export function SeasonCard({ mutations, season }: SeasonCardProps) {
    return (
        <DashboardSection className="space-y-0 overflow-hidden p-0">
            <Collapsible>
                <h3>
                    <CollapsibleTrigger className="group flex w-full items-center justify-between gap-4 px-5 py-5 text-left transition-colors hover:bg-white/[0.02]">
                        <div className="min-w-0">
                            <h2 className="text-lg font-bold text-white">
                                {season.name}
                            </h2>
                            <p className="text-sm text-white/45">
                                Order {season.order} · {season.splits.length}{' '}
                                splits
                            </p>
                        </div>
                        <ChevronDown className="h-5 w-5 text-white/45 transition-transform group-data-[state=open]:-rotate-180" />
                    </CollapsibleTrigger>
                </h3>

                <CollapsibleContent>
                    <div className="space-y-4 border-t border-white/5 px-5 py-5">
                        <AddSplitForm
                            createSplit={mutations.createSplit}
                            seasonId={season.id}
                        />
                        <div className="space-y-3">
                            {season.splits.map(split => (
                                <SeasonSplitRow
                                    key={split.id}
                                    setCurrentSplit={mutations.setCurrentSplit}
                                    split={split}
                                    upsertWindow={mutations.upsertWindow}
                                />
                            ))}
                        </div>
                    </div>
                </CollapsibleContent>
            </Collapsible>
        </DashboardSection>
    )
}

function AddSplitForm({
    createSplit,
    seasonId,
}: {
    createSplit: SeasonMutations['createSplit']
    seasonId: number
}) {
    const [name, setName] = useState('')
    const [order, setOrder] = useState('')

    return (
        <div className={`space-y-3 p-4 ${dashboardInsetCardClass}`}>
            <div>
                <div className="text-sm font-semibold text-white">
                    Add Split
                </div>
                <div className={dashboardHelperClass}>
                    Create a new split under this season.
                </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <input
                    aria-label="Split name"
                    className={insetInputClass}
                    onChange={e => {
                        setName(e.target.value)
                    }}
                    placeholder="Split 1"
                    type="text"
                    value={name}
                />
                <input
                    aria-label="Split order"
                    className={insetInputClass}
                    onChange={e => {
                        setOrder(e.target.value)
                    }}
                    placeholder="1"
                    type="number"
                    value={order}
                />
                <Button
                    className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                    disabled={!order || createSplit.isPending}
                    onClick={() => {
                        createSplit.mutate({
                            name: name.trim() || null,
                            order: Number(order),
                            seasonId,
                        })
                    }}
                    type="button">
                    Add Split
                </Button>
            </div>

            {createSplit.variables?.seasonId === seasonId && (
                <DashboardError message={createSplit.error?.message} />
            )}
        </div>
    )
}
