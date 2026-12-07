import { useQuery } from '@tanstack/react-query'
import { preload } from 'react-dom'
import { useLocation } from 'react-router'

import { api } from '@/lib/api'
import { heroImage, jsonLdPayload, metaQueryKey } from '@/lib/document-meta.ts'

export default function RouteMeta() {
    const { pathname } = useLocation()
    const { data } = useQuery({
        queryFn: () => api.getMeta(pathname),
        gcTime: 30 * 60 * 1000,
        queryKey: metaQueryKey(pathname),
        staleTime: 5 * 60 * 1000,
    })

    if (!data) return null

    const hero = heroImage(data)
    if (hero)
        preload(hero.url, {
            as: 'image',
            fetchPriority: 'high',
            referrerPolicy: 'no-referrer',
        })

    return (
        <>
            <title>{data.title}</title>
            <meta content={data.description} name="description" />
            <link href={data.canonical} rel="canonical" />
            <meta
                content={
                    data.noindex
                        ? 'noindex, follow'
                        : 'index, follow, max-image-preview:large'
                }
                name="robots"
            />
            <meta content="Prosbase" property="og:site_name" />
            <meta content={data.title} property="og:title" />
            <meta content={data.description} property="og:description" />
            <meta content={data.ogImage} property="og:image" />
            <meta content={data.ogType} property="og:type" />
            <meta content={data.canonical} property="og:url" />
            <meta content="summary_large_image" name="twitter:card" />
            <meta content={data.title} name="twitter:title" />
            <meta content={data.description} name="twitter:description" />
            <meta content={data.ogImage} name="twitter:image" />
            {data.jsonLd?.map(node => (
                <script
                    dangerouslySetInnerHTML={{ __html: jsonLdPayload(node) }}
                    key={jsonLdPayload(node)}
                    type="application/ld+json"
                />
            ))}
        </>
    )
}
