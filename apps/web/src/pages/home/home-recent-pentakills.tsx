import { useQuery } from '@tanstack/react-query'

import { PentakillVideoGrid } from '@/features/pentakills/pentakill-video-grid.tsx'
import { pentakillQueries } from '@/pages/pentakills/pentakills.queries.ts'

import { HomeSection } from './home-section.tsx'
import { SectionError } from './home-status.tsx'

const PENTAKILLS = 4

export function HomeRecentPentakills() {
    const query = useQuery(pentakillQueries.latest(PENTAKILLS))

    return (
        <HomeSection
            icon="baron"
            title="Recent Pentakills"
            viewAllTo="/pentakills">
            <SectionError query={query} />
            {!query.isLoadingError && (
                <PentakillVideoGrid
                    emptyMessage="No pentakill videos yet."
                    isLoading={query.isLoading}
                    rows={query.data?.data ?? []}
                    showPlayer
                />
            )}
        </HomeSection>
    )
}
