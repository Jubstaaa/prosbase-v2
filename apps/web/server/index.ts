import { createApp } from './app.ts'
import { parseWebServerEnv } from './env.ts'

const env = parseWebServerEnv(process.env)

const app = createApp({
    // Relative to the working directory, like the static root in app.ts: the image runs the
    // bundle from /app next to dist, and the source runs from apps/web.
    indexHtml: await Bun.file('dist/index.html').text(),
    apiOrigin: env.API_ORIGIN,
    siteUrl: env.SITE_URL,
})

export default {
    port: env.PORT,
    fetch: app.fetch,
}
