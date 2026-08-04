import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api.ts'
import { PageContent } from '@/components/page-content.tsx'
import { ProbuildsFeed } from '@/components/probuilds-feed.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

export function ProbuildsPage() {
    // /probuilds/patch/:patch is an indexable landing page pinned to one patch.
    const { patch } = useParams()

    const { data: patches, isLoading: isLoadingPatches } = useQuery({
        queryKey: ['probuild-patches'],
        queryFn: api.probuildPatches,
        enabled: Boolean(patch),
        staleTime: 60 * 60 * 1000,
    })

    const baseFilters = useMemo(() => (patch ? { patch } : undefined), [patch])

    // Wait for the patch list before rejecting: bailing out early would 404 a valid patch
    // on first paint. The API answers 404 for an unknown patch, so the page agrees.
    if (patch && !isLoadingPatches && patches && !patches.includes(patch)) return <NotFoundPage />

    return (
        <PageContent
            title={patch ? `Patch ${patch} Pro Builds` : 'Probuilds'}
            subtitle={patch
                ? `Builds professional players used on patch ${patch}`
                : 'Latest builds from professional players'}
        >
            <ProbuildsFeed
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
