import { DEFAULT_REDIS_URL } from '@prosbase/db/redis'
import { DEFAULT_LOG_LEVEL, LOG_LEVELS } from '@prosbase/shared/logger'
import { normalizeSiteUrl } from '@prosbase/shared/site-url'
import { Secret } from 'otpauth'
import { z } from 'zod'

const EXAMPLE_JWT_SECRET = 'dev-only-jwt-secret-never-use-in-production'

function decodesToTotpKey(value: string): boolean {
    try {
        return Secret.fromBase32(value).bytes.length >= 16
    } catch {
        return false
    }
}

const apiEnvSchema = z
    .object({
        ADMIN_PASSWORD: z.string(),

        ADMIN_TOTP_SECRET: z
            .string()
            .refine(
                decodesToTotpKey,
                'ADMIN_TOTP_SECRET must be base32 that decodes to at least 16 bytes'
            )
            .optional(),
        CACHE_REDIS_URL: z.string().optional(),
        CORS_ORIGIN: z
            .string()
            .default('http://localhost:3000')
            .transform(value => value.split(',').map(origin => origin.trim())),
        DATABASE_URL: z.string(),
        DO_SPACES_BUCKET: z.string().optional(),
        DO_SPACES_ENDPOINT: z.string().optional(),
        DO_SPACES_KEY: z.string().optional(),
        DO_SPACES_PUBLIC_URL: z.string().optional(),
        DO_SPACES_REGION: z.string().optional(),
        DO_SPACES_SECRET: z.string().optional(),
        GLITCHTIP_DSN: z.url().optional(),

        JWT_SECRET: z
            .string()
            .min(32, 'JWT_SECRET must be at least 32 characters'),
        LOG_LEVEL: z.enum(LOG_LEVELS).default(DEFAULT_LOG_LEVEL),
        MONGODB_URL: z.string(),
        NODE_ENV: z.string().optional(),
        OVERLAY_KEY: z.string().optional(),
        PORT: z.coerce.number().int().min(1).max(65535).default(3001),
        PROFILE_DISCORD_WEBHOOK_URL: z.string().optional(),
        REDIS_URL: z.string().default(DEFAULT_REDIS_URL),
        RIOT_API_KEY: z.string().optional(),

        SITE_URL: z.string().optional().transform(normalizeSiteUrl),
    })
    .refine(
        env =>
            env.NODE_ENV !== 'production' ||
            env.JWT_SECRET !== EXAMPLE_JWT_SECRET,
        {
            error: 'JWT_SECRET is the public .env.example value; generate one with openssl rand -base64 48',
            path: ['JWT_SECRET'],
        }
    )

export type ApiEnv = z.infer<typeof apiEnvSchema>

export function parseApiEnv(
    source: Record<string, string | undefined>
): ApiEnv {
    const result = apiEnvSchema.safeParse(
        Object.fromEntries(
            Object.entries(source).filter(([, value]) => value !== '')
        )
    )
    if (!result.success)
        throw new Error(
            `Invalid API environment:\n${z.prettifyError(result.error)}`
        )
    return result.data
}

export function usesExampleJwtSecret(
    parsed: Pick<ApiEnv, 'JWT_SECRET'>
): boolean {
    return parsed.JWT_SECRET === EXAMPLE_JWT_SECRET
}

export const env = parseApiEnv(process.env)
