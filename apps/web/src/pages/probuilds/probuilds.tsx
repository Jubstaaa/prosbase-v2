import { useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { PageContent } from '@/components/shared/page-content.tsx'
import { ProbuildsFeed } from '@/features/probuilds/probuilds-feed.tsx'
import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

export function ProbuildsPage() {
    const { patch } = useParams()
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()

    const goToPatch = (next: null | string) => {
        const search = new URLSearchParams(searchParams)
        search.delete('patch')
        void navigate({
            pathname: next ? `/probuilds/patch/${next}` : '/probuilds',
            search: search.toString(),
        })
    }

    const baseFilters = useMemo(() => (patch ? { patch } : undefined), [patch])

    if (patch && !PATCH_PATTERN.test(patch)) return <NotFoundPage />

    return (
        <PageContent
            subtitle={
                patch
                    ? `Builds professional players used on patch ${patch}`
                    : 'Latest builds from professional players'
            }
            title={patch ? `Patch ${patch} Pro Builds` : 'Probuilds'}>
            <ProbuildsFeed
                baseFilters={baseFilters}
                emptyMessage="No builds found"
                filtersInUrl
                filterVariant="card"
                key={patch}
                onPatchChange={patch ? goToPatch : undefined}
                showChampionFilter
                useVirtualList
            />
        </PageContent>
    )
}
