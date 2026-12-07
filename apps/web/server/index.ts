import type { ServerBuild } from 'react-router'

import { createServiceLogger } from '@prosbase/shared/logger'
import { createRequestHandler } from 'react-router'

import { parseWebServerEnv } from '../src/lib/web-env.server.ts'
import { createApp } from './app.ts'

const env = parseWebServerEnv(process.env)

const app = createApp({
    apiOrigin: env.API_ORIGIN,
    handleDocument: createRequestHandler(
        () =>
            import('virtual:react-router/server-build') as Promise<ServerBuild>,
        import.meta.env.MODE
    ),
    logger: createServiceLogger('web'),
    siteUrl: env.SITE_URL,
})

export default {
    fetch: app.fetch,
    port: env.PORT,
}
