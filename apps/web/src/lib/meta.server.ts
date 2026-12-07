import { createServiceLogger } from '@prosbase/shared/logger'

import { createMetaLookup } from './meta-lookup.ts'
import { parseWebServerEnv } from './web-env.server.ts'

const env = parseWebServerEnv(process.env)

export const siteUrl = env.SITE_URL

export const lookupMeta = createMetaLookup({
    apiOrigin: env.API_ORIGIN,
    logger: createServiceLogger('web'),
})
