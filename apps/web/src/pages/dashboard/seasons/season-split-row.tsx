import { Disclosure } from '@heroui/react'
import { SUMMONER_REGIONS } from '@prosbase/shared/constants'

import type { AdminApiResult } from '@/lib/admin-api.ts'
import type { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { Button } from '@/components/ui/button.tsx'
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
        <Disclosure className={`${dashboardInsetCardClass} overflow-hidden`}>
            <div className="flex items-center gap-3 pr-4 transition-colors hover:bg-white/[0.02]">
                <Disclosure.Heading className="min-w-0 flex-1">
                    <Disclosure.Trigger className="flex w-full min-w-0 items-center justify-between gap-4 py-4 pl-4 text-left">
                        <div className="min-w-0">
                            <div className="font-bold text-white">
                                {split.name ?? `Split ${split.order}`}
                            </div>
                            <div className="text-xs text-white/45">
                                Order {split.order}{' '}
                                {split.isCurrent ? '· Current Split' : ''}
                            </div>
                        </div>
                        <Disclosure.Indicator className="h-4 w-4 shrink-0 text-white/45" />
                    </Disclosure.Trigger>
                </Disclosure.Heading>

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

            <Disclosure.Content>
                <Disclosure.Body className="grid grid-cols-1 gap-3 border-t border-white/5 p-4 md:grid-cols-2 xl:grid-cols-3">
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
                                            ? new Date(existing.endAt)
                                                  .toISOString()
                                                  .slice(0, 16)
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
                </Disclosure.Body>
            </Disclosure.Content>
        </Disclosure>
    )
}

function windowStatus(window: Split['regionWindows'][number] | undefined) {
    if (window?.isArchived) return 'Archived'
    return window?.endAt ? 'Pending archive' : 'No end date'
}
