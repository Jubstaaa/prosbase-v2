import { ProbuildsFeed } from '@/features/probuilds/probuilds-feed.tsx'

interface ChampionProbuildsProps {
    championId: string
}

export function ChampionProbuilds({ championId }: ChampionProbuildsProps) {
    return (
        <ProbuildsFeed
            key={championId}
            queryKey={`champion-probuilds-${championId}`}
            baseFilters={{ championId }}
            emptyMessage="No builds found for this champion"
            showChampionFilter={false}
            filterVariant="card"
        />
    )
}
