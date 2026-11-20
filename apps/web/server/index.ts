import { normalizeSiteUrl } from '@prosbase/shared'
import { createApp } from './app.ts'

const app = createApp({
    // Relative to the working directory, like the static root in app.ts: the image runs the
    // bundle from /app next to dist, and the source runs from apps/web.
    indexHtml: await Bun.file('dist/index.html').text(),
    apiOrigin: (process.env.API_ORIGIN ?? 'http://api:3001').replace(/\/+$/, ''),
    siteUrl: normalizeSiteUrl(process.env.SITE_URL),
})

export default {
    port: Number(process.env.PORT ?? 80),
    fetch: app.fetch,
}
