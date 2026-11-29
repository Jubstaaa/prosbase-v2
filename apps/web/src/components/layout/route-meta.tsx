import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router'

import { api } from '@/lib/api'

export default function RouteMeta() {
    const { pathname } = useLocation()
    const { data } = useQuery({
        queryFn: () => api.getMeta(pathname),
        gcTime: 30 * 60 * 1000,
        queryKey: ['meta', pathname],
        staleTime: 5 * 60 * 1000,
    })

    if (!data) return null

    return (
        <>
            <title>{data.title}</title>
            <meta content={data.description} name="description" />
            <link href={data.canonical} rel="canonical" />
            {data.noindex && <meta content="noindex" name="robots" />}
            <meta content={data.title} property="og:title" />
            <meta content={data.description} property="og:description" />
            <meta content={data.ogImage} property="og:image" />
            <meta content={data.ogType} property="og:type" />
            <meta content={data.canonical} property="og:url" />
            <meta content="summary_large_image" name="twitter:card" />
            <meta content={data.title} name="twitter:title" />
            <meta content={data.description} name="twitter:description" />
            <meta content={data.ogImage} name="twitter:image" />
        </>
    )
}
