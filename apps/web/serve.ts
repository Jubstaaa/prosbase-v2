import { normalizeSiteUrl } from '@prosbase/types'
import { createApp } from './serve.app.ts'

const app = createApp({
    indexHtml: await Bun.file(`${import.meta.dir}/dist/index.html`).text(),
    apiOrigin: (process.env.API_ORIGIN ?? 'http://api:3001').replace(/\/+$/, ''),
    siteUrl: normalizeSiteUrl(process.env.SITE_URL),
})

export default {
    port: Number(process.env.PORT ?? 80),
    fetch: app.fetch,
}
