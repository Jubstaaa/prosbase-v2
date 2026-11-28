import { ProbuildsFeed } from '@/features/probuilds/probuilds-feed.tsx'

interface PlayerProbuildsProps {
    playerSlug: string
}

export function PlayerProbuilds({ playerSlug }: PlayerProbuildsProps) {
    return (
        <ProbuildsFeed
            baseFilters={{ playerSlug }}
            emptyMessage="No probuilds found for this player"
            filterVariant="card"
            key={playerSlug}
            showChampionFilter
        />
    )
}
