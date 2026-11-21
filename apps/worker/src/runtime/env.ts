import { DEFAULT_REDIS_URL } from '@prosbase/db/redis'
import { normalizeSiteUrl } from '@prosbase/shared'
import { DEFAULT_LOG_LEVEL, LOG_LEVELS } from '@prosbase/shared/logger'
import { z } from 'zod'

// What any module of the worker may read. The three entry points need different datastores
// (the esports worker runs on Redis alone in preview), so each one adds its own required keys
// with the schemas below instead of this one demanding all of them.
const workerEnvSchema = z.object({
    REDIS_URL: z.string().default(DEFAULT_REDIS_URL),
    CACHE_REDIS_URL: z.string().optional(),
    DATABASE_URL: z.string().optional(),
    MONGODB_URL: z.string().optional(),
    RIOT_API_KEY: z.string().optional(),
    SITE_URL: z.string().optional().transform(normalizeSiteUrl),
    // debug adds a line per BullMQ job and per scheduler skip.
    LOG_LEVEL: z.enum(LOG_LEVELS).default(DEFAULT_LOG_LEVEL),
    // Without them the stream-status job logs a warning and skips its run.
    TWITCH_CLIENT_ID: z.string().optional(),
    TWITCH_OAUTH_TOKEN: z.string().optional(),
    ESPORTS_DISCORD_WEBHOOK_URL: z.string().optional(),
    // Off is what keeps preview from writing Postgres, so an unrecognised value fails at
    // startup rather than being read as on. Unset means on, as in production.
    ESPORTS_RECORD: z.stringbool().default(true),
    // Read by @prosbase/lolesports; listed here so a rotated key is part of the checked env.
    LOLESPORTS_API_KEY: z.string().optional(),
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

// Recording writes finished series to Postgres; polling alone needs only Redis.
export const esportsWorkerEnvSchema = workerEnvSchema.refine((env) => !env.ESPORTS_RECORD || env.DATABASE_URL !== undefined, {
    path: ['DATABASE_URL'],
    message: 'DATABASE_URL is required unless ESPORTS_RECORD is false',
})

// Compose passes `${VAR}` as an empty string when the variable is missing from the env file,
// so an empty value has to mean "not set" or every optional feature would look configured.
export function parseWorkerEnv<T extends z.ZodType<WorkerEnv>>(schema: T, source: Record<string, string | undefined>): z.output<T> {
    const result = schema.safeParse(Object.fromEntries(Object.entries(source).filter(([, value]) => value !== '')))
    if (!result.success) throw new Error(`Invalid worker environment:\n${z.prettifyError(result.error)}`)
    return result.data
}

export const env = parseWorkerEnv(workerEnvSchema, process.env)
