export interface JsonLdNode {
    '@context'?: string
    '@type': string
    [key: string]: unknown
}

export type MetaStatus = 200 | 301 | 404 | 410 | 503

export interface RouteMeta {
    canonical: string

    championId?: string
    description: string
    h1?: string
    intro?: string
    jsonLd?: JsonLdNode[] | undefined
    noindex?: boolean | undefined
    ogImage: string
    ogType: 'article' | 'profile' | 'website'

    playerPhoto?: string
    redirect?: string
    status?: MetaStatus
    title: string
}
