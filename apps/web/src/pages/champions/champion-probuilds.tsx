import { ProbuildsFeed } from '@/features/probuilds/probuilds-feed.tsx'

interface ChampionProbuildsProps {
    championId: string
}

export function ChampionProbuilds({ championId }: ChampionProbuildsProps) {
    return (
        <ProbuildsFeed
            baseFilters={{ championId }}
            emptyMessage="No builds found for this champion"
            filterVariant="card"
            key={championId}
            showChampionFilter={false}
        />
    )
}
