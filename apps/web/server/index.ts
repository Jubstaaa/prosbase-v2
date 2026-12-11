import type { ServerBuild } from 'react-router'

import { initErrorReporting } from '@prosbase/shared/error-reporting'
import { createServiceLogger } from '@prosbase/shared/logger'
import { createRequestHandler } from 'react-router'
import * as build from 'virtual:react-router/server-build'

import { parseWebServerEnv } from '../src/lib/web-env.server.ts'
import { createApp, withErrorLogging } from './app.ts'

const env = parseWebServerEnv(process.env)
const logger = createServiceLogger('web')

initErrorReporting('web', import.meta.env.VITE_GLITCHTIP_DSN)

const app = createApp({
    apiOrigin: env.API_ORIGIN,
    handleDocument: createRequestHandler(
        withErrorLogging(build as ServerBuild, logger),
        import.meta.env.MODE
    ),
    logger,
    siteUrl: env.SITE_URL,
})

export default {
    fetch: app.fetch,
    port: env.PORT,
}
