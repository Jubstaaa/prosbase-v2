import { normalizeSiteUrl } from '@prosbase/shared'
import { z } from 'zod'

const webServerEnvSchema = z.object({
    // Where /api is proxied: the api service on the compose network.
    API_ORIGIN: z
        .url({ protocol: /^https?$/ })
        .default('http://api:3001')
        .transform((origin) => origin.replace(/\/+$/, '')),
    PORT: z.coerce.number().int().positive().default(80),
    SITE_URL: z.string().optional().transform(normalizeSiteUrl),
})

export type WebServerEnv = z.infer<typeof webServerEnvSchema>

// Compose passes `${VAR}` as an empty string when the variable is missing from the env file,
// so an empty value has to mean "not set".
export function parseWebServerEnv(source: Record<string, string | undefined>): WebServerEnv {
    const result = webServerEnvSchema.safeParse(Object.fromEntries(Object.entries(source).filter(([, value]) => value !== '')))
    if (!result.success) throw new Error(`Invalid web server environment:\n${z.prettifyError(result.error)}`)
    return result.data
}
