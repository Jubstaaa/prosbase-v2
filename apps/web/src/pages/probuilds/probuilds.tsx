import { useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { PageContent } from '@/components/page-content.tsx'
import { ProbuildsFeed } from '@/features/probuilds/probuilds-feed.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

export function ProbuildsPage() {
    // /probuilds/patch/:patch is an indexable landing page pinned to one patch.
    const { patch } = useParams()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()

    // On a patch page the path owns the patch, so picking another one moves to that patch's page.
    const goToPatch = (next: string | null) => {
        const search = new URLSearchParams(searchParams)
        search.delete('patch')
        void navigate({ pathname: next ? `/probuilds/patch/${next}` : '/probuilds', search: search.toString() })
    }

    const baseFilters = useMemo(() => (patch ? { patch } : undefined), [patch])

    // Only the shape is checked here. Confirming the patch exists needs a query, and the
    // API already does that when it resolves meta — so a nonexistent patch is a 404 for
    // crawlers while a reader just sees an empty feed with the filters intact.
    if (patch && !PATCH_PATTERN.test(patch)) return <NotFoundPage />

    return (
        <PageContent
            title={patch ? `Patch ${patch} Pro Builds` : 'Probuilds'}
            subtitle={patch ? `Builds professional players used on patch ${patch}` : 'Latest builds from professional players'}
        >
            <ProbuildsFeed
                key={patch}
                baseFilters={baseFilters}
                emptyMessage="No builds found"
                showChampionFilter
                useVirtualList
                filterVariant="card"
                filtersInUrl
                onPatchChange={patch ? goToPatch : undefined}
            />
        </PageContent>
    )
}
