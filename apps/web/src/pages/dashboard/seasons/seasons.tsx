import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@heroui/react'
import { Plus } from 'lucide-react'
import { adminQueries } from '@/pages/dashboard/dashboard.queries.ts'
import { useSeasonMutations } from '@/pages/dashboard/use-dashboard-mutations.ts'
import { getErrorMessage } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import {
    DashboardError,
    DashboardListState,
    DashboardSection,
    dashboardInsetCardClass,
    dashboardLabelClass,
} from '@/components/dashboard-ui.tsx'
import { CreateSeasonModal } from './create-season-modal.tsx'
import { SeasonCard } from './season-card.tsx'

function StatCard({ label, value }: { label: string; value: number }) {
    return (
        <div className={`p-4 ${dashboardInsetCardClass}`}>
            <div className={dashboardLabelClass}>{label}</div>
            <div className="mt-2 text-2xl font-bold text-white">{value}</div>
        </div>
    )
}

export function DashboardSeasonsPage() {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const { data: seasons = [], isLoading, isError, error, refetch } = useQuery(adminQueries.seasons())
    const { createSeason, createSplit, setCurrentSplit, upsertWindow } = useSeasonMutations()

    return (
        <PageContent title="Seasons" subtitle="Manage seasons, splits, current split, and region archive windows">
            <div className="space-y-6">
                <DashboardSection>
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div className="grid grid-cols-2 gap-3 md:flex md:items-center">
                            <StatCard label="Seasons" value={seasons.length} />
                            <StatCard label="Splits" value={seasons.reduce((sum, season) => sum + (season.splits?.length ?? 0), 0)} />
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
                    <DashboardError
                        message={isError ? getErrorMessage(error, 'Failed to load seasons') : null}
                        onRetry={() => void refetch()}
                    />
                </DashboardSection>

                <DashboardListState isLoading={isLoading} isEmpty={false} emptyMessage={null}>
                    <div className="space-y-4">
                        {seasons.map((season) => (
                            <SeasonCard key={season.id} season={season} mutations={{ createSplit, setCurrentSplit, upsertWindow }} />
                        ))}
                    </div>
                </DashboardListState>
            </div>

            <CreateSeasonModal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} createSeason={createSeason} />
        </PageContent>
    )
}
