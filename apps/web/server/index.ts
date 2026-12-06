import { createServiceLogger } from '@prosbase/shared/logger'

import { createApp } from './app.ts'
import { parseWebServerEnv } from './env.ts'

const env = parseWebServerEnv(process.env)

const app = createApp({
    apiOrigin: env.API_ORIGIN,
    indexHtml: await Bun.file('dist/index.html').text(),
    logger: createServiceLogger('web'),
    siteUrl: env.SITE_URL,
})

export default {
    fetch: app.fetch,
    port: env.PORT,
}
