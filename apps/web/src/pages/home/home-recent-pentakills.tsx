import { useQuery } from '@tanstack/react-query'

import { PentakillVideoGrid } from '@/features/pentakills/pentakill-video-grid.tsx'

import { HomeSection } from './home-section.tsx'
import { SectionError } from './home-status.tsx'
import { homeQueries } from './home.queries.ts'

export function HomeRecentPentakills() {
    const query = useQuery(homeQueries.pentakills())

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
