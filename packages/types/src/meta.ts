export interface RouteMeta {
    title: string
    description: string
    canonical: string
    ogImage: string
    ogType: 'website' | 'profile' | 'article'
    noindex?: boolean
}
