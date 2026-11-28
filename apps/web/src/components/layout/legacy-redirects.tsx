import { Navigate, useLocation, useParams } from 'react-router'

import { NotFoundPage } from '@/pages/not-found/not-found.tsx'

export function LegacyLolPrefixRedirect() {
    const location = useLocation()
    const nextPath = location.pathname.replace(/^\/lol(?=\/|$)/, '') || '/'
    return (
        <Navigate
            replace
            to={`${nextPath}${location.search}${location.hash}`}
        />
    )
}

export function LegacyPlayerSlugRedirect() {
    const { slug } = useParams<{ slug: string }>()
    const location = useLocation()

    if (!slug) return <NotFoundPage />

    return (
        <Navigate
            replace
            to={`/player/${slug}${location.search}${location.hash}`}
        />
    )
}
