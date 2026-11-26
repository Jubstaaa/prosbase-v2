import { Hono } from 'hono'
import type { Context } from 'hono'
import { getSitemapFile } from './sitemap.service.ts'

// Rebuilt hourly in memory; the edge may keep a copy for as long.
const CACHE_CONTROL = 'public, max-age=3600, s-maxage=3600'

async function serve(c: Context, name: string) {
    const xml = await getSitemapFile(name)
    if (!xml) return c.notFound()
    return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': CACHE_CONTROL })
}

export const sitemapRoutes = new Hono()
    .get('/sitemap.xml', (c) => serve(c, 'sitemap.xml'))
    // Only names renderSitemaps can produce, so a made-up name cannot start a rebuild.
    .get('/sitemaps/:file{(?:static|champions|patches|(?:players|teams|leagues)-\\d+)\\.xml}', (c) =>
        serve(c, `sitemaps/${c.req.param('file')}`),
    )
