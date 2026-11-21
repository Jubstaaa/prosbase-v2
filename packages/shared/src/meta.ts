export type MetaStatus = 200 | 301 | 404 | 410 | 503

export interface JsonLdNode {
    '@context'?: string
    '@type': string
    [key: string]: unknown
}

export interface RouteMeta {
    title: string
    description: string
    canonical: string
    ogImage: string
    ogType: 'website' | 'profile' | 'article'
    noindex?: boolean
    status?: MetaStatus
    redirect?: string
    h1?: string
    intro?: string
    jsonLd?: JsonLdNode[]
    /** Player pages' photo, the page's largest image, so the web server can preload it with the HTML. */
    playerPhoto?: string
    /** Champion pages' Data Dragon id, so the web server can preload and paint the splash, the page's largest image. */
    championId?: string
}
