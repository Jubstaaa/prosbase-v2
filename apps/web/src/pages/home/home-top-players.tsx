import { useQuery } from '@tanstack/react-query'

import { LeaderboardRow } from '@/features/leaderboard/leaderboard-row-cells.tsx'

import { HomeSection } from './home-section.tsx'
import { SectionError, SectionSkeleton } from './home-status.tsx'
import { homeQueries, TOP_PLAYERS } from './home.queries.ts'

export function HomeTopPlayers() {
    const query = useQuery(homeQueries.topPlayers())
    const topPlayers = query.data?.data ?? []

    return (
        <HomeSection
            icon="leaderboard"
            title="Top Ranked Pros"
            viewAllTo="/leaderboards">
            {query.isLoading && <SectionSkeleton rows={TOP_PLAYERS} />}
            <SectionError query={query} />
            {topPlayers.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-white/5 bg-pb-graymid">
                    {topPlayers.map((row, index) => (
                        <LeaderboardRow
                            index={index}
                            key={row.player.id}
                            row={row}
                            showLeague
                        />
                    ))}
                </div>
            )}
        </HomeSection>
    )
}
