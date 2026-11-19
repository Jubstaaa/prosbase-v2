import { useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export default function RouteMeta() {
    const { pathname } = useLocation()
    const { data } = useQuery({
        queryKey: ['route-meta', pathname],
        queryFn: () => api.getMeta(pathname),
        staleTime: 5 * 60 * 1000,
        gcTime: 30 * 60 * 1000,
    })

    if (!data) return null

    return (
        <>
            <title>{data.title}</title>
            <meta name="description" content={data.description} />
            <link rel="canonical" href={data.canonical} />
            {data.noindex && <meta name="robots" content="noindex" />}
            <meta property="og:title" content={data.title} />
            <meta property="og:description" content={data.description} />
            <meta property="og:image" content={data.ogImage} />
            <meta property="og:type" content={data.ogType} />
            <meta property="og:url" content={data.canonical} />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={data.title} />
            <meta name="twitter:description" content={data.description} />
            <meta name="twitter:image" content={data.ogImage} />
        </>
    )
}
