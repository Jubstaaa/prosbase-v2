import {
    fromDate,
    getLocalTimeZone,
    toCalendarDateTime,
} from '@internationalized/date'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { ChevronDown } from 'lucide-react'

import type { AdminApiResult } from '@/lib/admin-api.ts'
import type { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { Button } from '@/components/ui/button.tsx'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible.tsx'
import {
    dashboardInputClass,
    dashboardInsetCardClass,
} from '@/features/dashboard/dashboard-ui.tsx'

type SeasonMutations = ReturnType<typeof useSeasonMutations>
interface SeasonSplitRowProps {
    setCurrentSplit: SeasonMutations['setCurrentSplit']
    split: Split
    upsertWindow: SeasonMutations['upsertWindow']
}

type Split = NonNullable<AdminApiResult<'getSeasons'>[number]['splits']>[number]

export function SeasonSplitRow({
    setCurrentSplit,
    split,
    upsertWindow,
}: SeasonSplitRowProps) {
    return (
        <Collapsible className={`${dashboardInsetCardClass} overflow-hidden`}>
            <div className="flex items-center gap-3 pr-4 transition-colors hover:bg-white/[0.02]">
                <h3 className="min-w-0 flex-1">
                    <CollapsibleTrigger className="group flex w-full min-w-0 items-center justify-between gap-4 py-4 pl-4 text-left">
                        <div className="min-w-0">
                            <div className="font-bold text-white">
                                {split.name ?? `Split ${split.order}`}
                            </div>
                            <div className="text-xs text-white/45">
                                Order {split.order}{' '}
                                {split.isCurrent ? '· Current Split' : ''}
                            </div>
                        </div>
                        <ChevronDown className="h-4 w-4 shrink-0 text-white/45 transition-transform group-data-[state=open]:-rotate-180" />
                    </CollapsibleTrigger>
                </h3>

                <Button
                    className={
                        split.isCurrent
                            ? 'h-9 rounded-xl bg-brand-700 text-white'
                            : 'h-9 rounded-xl bg-pb-graymid text-white'
                    }
                    onClick={() => {
                        setCurrentSplit.mutate(split.id)
                    }}
                    size="sm"
                    type="button">
                    {split.isCurrent ? 'Current' : 'Set Current'}
                </Button>
            </div>

            <CollapsibleContent>
                <div className="grid grid-cols-1 gap-3 border-t border-white/5 p-4 md:grid-cols-2 xl:grid-cols-3">
                    {SUMMONER_REGIONS.map(({ code: region }) => {
                        const existing = split.regionWindows.find(
                            window => window.regionCode === region
                        )

                        return (
                            <div
                                className="rounded-xl border border-white/5 bg-pb-graymid p-3"
                                key={region}>
                                <div className="mb-2 text-xs font-bold text-white/60">
                                    {region}
                                </div>
                                <input
                                    aria-label={`${region} archive date`}
                                    className={dashboardInputClass}
                                    defaultValue={
                                        existing?.endAt
                                            ? toLocalInputValue(existing.endAt)
                                            : ''
                                    }
                                    onBlur={e => {
                                        upsertWindow.mutate({
                                            endAt: e.target.value
                                                ? new Date(
                                                      e.target.value
                                                  ).toISOString()
                                                : null,
                                            regionCode: region,
                                            splitId: split.id,
                                        })
                                    }}
                                    type="datetime-local"
                                />
                                <div className="mt-2 text-2xs text-white/40">
                                    {windowStatus(existing)}
                                </div>
                            </div>
                        )
                    })}
                </div>
            </CollapsibleContent>
        </Collapsible>
    )
}

function toLocalInputValue(instant: Date | string): string {
    return toCalendarDateTime(fromDate(new Date(instant), getLocalTimeZone()))
        .toString()
        .slice(0, 16)
}

function windowStatus(window: Split['regionWindows'][number] | undefined) {
    if (window?.isArchived) return 'Archived'
    return window?.endAt ? 'Pending archive' : 'No end date'
}
