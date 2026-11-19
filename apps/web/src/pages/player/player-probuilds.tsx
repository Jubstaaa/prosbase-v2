import { ProbuildsFeed } from '@/features/probuilds/probuilds-feed.tsx'

interface PlayerProbuildsProps {
    playerSlug: string
}

export function PlayerProbuilds({ playerSlug }: PlayerProbuildsProps) {
    return (
        <ProbuildsFeed
            key={playerSlug}
            queryKey={`player-probuilds-${playerSlug}`}
            baseFilters={{ playerSlug }}
            emptyMessage="No probuilds found for this player"
            showChampionFilter
            filterVariant="card"
        />
    )
}
