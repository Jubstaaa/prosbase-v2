import type { ServerBuild } from 'react-router'

import { createServiceLogger } from '@prosbase/shared/logger'
import { createRequestHandler } from 'react-router'
import * as build from 'virtual:react-router/server-build'

import { parseWebServerEnv } from '../src/lib/web-env.server.ts'
import { createApp } from './app.ts'

const env = parseWebServerEnv(process.env)

const app = createApp({
    apiOrigin: env.API_ORIGIN,
    handleDocument: createRequestHandler(
        build as ServerBuild,
        import.meta.env.MODE
    ),
    logger: createServiceLogger('web'),
    siteUrl: env.SITE_URL,
})

export default {
    fetch: app.fetch,
    port: env.PORT,
}
