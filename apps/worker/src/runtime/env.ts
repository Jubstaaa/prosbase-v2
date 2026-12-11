import { DEFAULT_REDIS_URL } from '@prosbase/db/redis'
import { DEFAULT_LOG_LEVEL, LOG_LEVELS } from '@prosbase/shared/logger'
import { normalizeSiteUrl } from '@prosbase/shared/site-url'
import { z } from 'zod'

const workerEnvSchema = z.object({
    CACHE_REDIS_URL: z.string().optional(),
    DATABASE_URL: z.string().optional(),
    ESPORTS_DISCORD_WEBHOOK_URL: z.string().optional(),

    ESPORTS_RECORD: z.stringbool().default(true),

    GLITCHTIP_DSN: z.url().optional(),

    LOG_LEVEL: z.enum(LOG_LEVELS).default(DEFAULT_LOG_LEVEL),

    LOLESPORTS_API_KEY: z.string().optional(),
    MONGODB_URL: z.string().optional(),
    REDIS_URL: z.string().default(DEFAULT_REDIS_URL),
    RIOT_API_KEY: z.string().optional(),
    SITE_URL: z.string().optional().transform(normalizeSiteUrl),

    TWITCH_CLIENT_ID: z.string().optional(),
    TWITCH_OAUTH_TOKEN: z.string().optional(),
})

export type WorkerEnv = z.infer<typeof workerEnvSchema>

export const mainWorkerEnvSchema = workerEnvSchema.extend({
    DATABASE_URL: z.string(),
    RIOT_API_KEY: z.string(),
})

export const matchWorkerEnvSchema = workerEnvSchema.extend({
    DATABASE_URL: z.string(),
    MONGODB_URL: z.string(),
    RIOT_API_KEY: z.string(),
})

export const esportsWorkerEnvSchema = workerEnvSchema.refine(
    env => !env.ESPORTS_RECORD || env.DATABASE_URL !== undefined,
    {
        error: 'DATABASE_URL is required unless ESPORTS_RECORD is false',
        path: ['DATABASE_URL'],
    }
)

export function parseWorkerEnv<T extends z.ZodType<WorkerEnv>>(
    schema: T,
    source: Record<string, string | undefined>
): z.output<T> {
    const result = schema.safeParse(
        Object.fromEntries(
            Object.entries(source).filter(([, value]) => value !== '')
        )
    )
    if (!result.success)
        throw new Error(
            `Invalid worker environment:\n${z.prettifyError(result.error)}`
        )
    return result.data
}

export const env = parseWorkerEnv(workerEnvSchema, process.env)
