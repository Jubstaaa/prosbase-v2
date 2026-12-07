import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'

import { PageContent } from '@/components/shared/page-content.tsx'
import { Button } from '@/components/ui/button.tsx'
import {
    DashboardError,
    dashboardInsetCardClass,
    dashboardLabelClass,
    DashboardListState,
    DashboardSection,
} from '@/features/dashboard/dashboard-ui.tsx'
import { getErrorMessage } from '@/lib/api-core.ts'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'

import { CreateSeasonModal } from './create-season-modal.tsx'
import { SeasonCard } from './season-card.tsx'

export function DashboardSeasonsPage() {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const {
        data: seasons = [],
        error,
        isError,
        isLoading,
        refetch,
    } = useQuery(adminQueries.seasons())
    const { createSeason, createSplit, setCurrentSplit, upsertWindow } =
        useSeasonMutations()

    return (
        <PageContent
            subtitle="Manage seasons, splits, current split, and region archive windows"
            title="Seasons">
            <div className="space-y-6">
                <DashboardSection>
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="grid grid-cols-2 gap-3 md:flex md:items-center">
                            <StatCard label="Seasons" value={seasons.length} />
                            <StatCard
                                label="Splits"
                                value={seasons.reduce(
                                    (sum, season) => sum + season.splits.length,
                                    0
                                )}
                            />
                        </div>

                        <Button
                            className="h-10 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white"
                            onClick={() => {
                                setIsCreateModalOpen(true)
                            }}
                            type="button">
                            <Plus className="h-4 w-4" />
                            Create Season
                        </Button>
                    </div>

                    <DashboardError message={setCurrentSplit.error?.message} />
                    <DashboardError message={upsertWindow.error?.message} />
                    <DashboardError
                        message={
                            isError
                                ? getErrorMessage(
                                      error,
                                      'Failed to load seasons'
                                  )
                                : null
                        }
                        onRetry={() => void refetch()}
                    />
                </DashboardSection>

                <DashboardListState
                    emptyMessage={null}
                    isEmpty={false}
                    isLoading={isLoading}>
                    <div className="space-y-4">
                        {seasons.map(season => (
                            <SeasonCard
                                key={season.id}
                                mutations={{
                                    createSplit,
                                    setCurrentSplit,
                                    upsertWindow,
                                }}
                                season={season}
                            />
                        ))}
                    </div>
                </DashboardListState>
            </div>

            <CreateSeasonModal
                createSeason={createSeason}
                isOpen={isCreateModalOpen}
                onClose={() => {
                    setIsCreateModalOpen(false)
                }}
            />
        </PageContent>
    )
}

function StatCard({ label, value }: { label: string; value: number }) {
    return (
        <div className={`p-4 ${dashboardInsetCardClass}`}>
            <div className={dashboardLabelClass}>{label}</div>
            <div className="mt-2 text-2xl font-bold text-white">{value}</div>
        </div>
    )
}
