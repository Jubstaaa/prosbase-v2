import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { PageContent } from '@/components/page-content.tsx'
import { ProbuildsFeed } from '@/components/probuilds-feed.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

export function ProbuildsPage() {
    // /probuilds/patch/:patch is an indexable landing page pinned to one patch.
    const { patch } = useParams()

    const baseFilters = useMemo(() => (patch ? { patch } : undefined), [patch])

    // Only the shape is checked here. Confirming the patch exists needs a query, and the
    // API already does that when it resolves meta — so a nonexistent patch is a 404 for
    // crawlers while a reader just sees an empty feed with the filters intact.
    if (patch && !PATCH_PATTERN.test(patch)) return <NotFoundPage />

    return (
        <PageContent
            title={patch ? `Patch ${patch} Pro Builds` : 'Probuilds'}
            subtitle={patch
                ? `Builds professional players used on patch ${patch}`
                : 'Latest builds from professional players'}
        >
            <ProbuildsFeed
                key={patch}
                baseFilters={baseFilters}
                queryKey={patch ? `probuilds-patch-${patch}` : 'probuilds-page'}
                emptyMessage="No builds found"
                showChampionFilter
                useVirtualList
                filterVariant="card"
            />
        </PageContent>
    )
}
