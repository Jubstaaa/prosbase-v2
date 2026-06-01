import { PageContent } from '@/components/page-content.tsx'
import { ProbuildsFeed } from '@/components/probuilds-feed.tsx'

export function ProbuildsPage() {
    return (
        <PageContent
            title="Probuilds"
            subtitle="Latest builds from professional players"
        >
            <ProbuildsFeed
                queryKey="probuilds-page"
                emptyMessage="No builds found"
                showChampionFilter
                showPatchFilter
                useVirtualList
                filterVariant="card"
            />
        </PageContent>
    )
}
