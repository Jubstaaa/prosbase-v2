import type { Context } from 'hono'

import { Hono } from 'hono'

import { getSitemapFile } from './sitemap.service.ts'

const CACHE_CONTROL = 'public, max-age=3600, s-maxage=3600'

async function serve(c: Context, name: string) {
    const xml = await getSitemapFile(name)
    if (!xml) return c.notFound()
    return c.body(xml, 200, {
        'Cache-Control': CACHE_CONTROL,
        'Content-Type': 'application/xml; charset=utf-8',
    })
}

export const sitemapRoutes = new Hono()
    .get('/sitemap.xml', c => serve(c, 'sitemap.xml'))

    .get(
        '/sitemaps/:file{(?:static|champions|patches|(?:players|teams|leagues)-\\d+)\\.xml}',
        c => serve(c, `sitemaps/${c.req.param('file')}`)
    )
