import { createApp } from './serve.app.ts'

const app = createApp({
    indexHtml: await Bun.file(`${import.meta.dir}/dist/index.html`).text(),
    apiOrigin: (process.env.API_ORIGIN ?? 'http://api:3001').replace(/\/+$/, ''),
    // `||` not `??`: docker-compose passes SITE_URL through as an empty string when
    // it is absent from .env, and an empty string must still fall back.
    siteUrl: (process.env.SITE_URL || 'https://prosbase.com').replace(/\/+$/, ''),
})

export default {
    port: Number(process.env.PORT ?? 80),
    fetch: app.fetch,
}
