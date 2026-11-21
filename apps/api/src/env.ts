import { DEFAULT_REDIS_URL } from '@prosbase/db/redis'
import { normalizeSiteUrl } from '@prosbase/shared'
import { DEFAULT_LOG_LEVEL, LOG_LEVELS } from '@prosbase/shared/logger'
import { Secret } from 'otpauth'
import { z } from 'zod'

// What .env.example ships so the quick start runs unedited. It is public, so production refuses it.
const EXAMPLE_JWT_SECRET = 'dev-only-jwt-secret-never-use-in-production'

// The base32 decoder drops spaces and stray bits, so " " or "A" would quietly become an empty
// key that anyone can compute codes for.
function decodesToTotpKey(value: string): boolean {
    try {
        return Secret.fromBase32(value).bytes.length >= 16
    } catch {
        return false
    }
}

// Optional features (overlay, image uploads, Discord posts) stay optional: each one switches
// itself off when its keys are missing, and the preview stack runs without them.
const apiEnvSchema = z
    .object({
        ADMIN_PASSWORD: z.string(),
        // HS256 tokens can be brute-forced offline against a short secret; 32 is the floor for the
        // `openssl rand -base64 48` the setup docs suggest.
        JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
        DATABASE_URL: z.string(),
        MONGODB_URL: z.string(),
        REDIS_URL: z.string().default(DEFAULT_REDIS_URL),
        CACHE_REDIS_URL: z.string().optional(),
        PORT: z.coerce.number().int().min(1).max(65535).default(3001),
        NODE_ENV: z.string().optional(),
        LOG_LEVEL: z.enum(LOG_LEVELS).default(DEFAULT_LOG_LEVEL),
        CORS_ORIGIN: z
            .string()
            .default('http://localhost:3000')
            .transform((value) => value.split(',').map((origin) => origin.trim())),
        SITE_URL: z.string().optional().transform(normalizeSiteUrl),
        // Optional because live game checks and admin account lookups are the only users, and
        // the preview stack may run without a key. @prosbase/riot-api reads it from process.env
        // itself, since the worker shares that package.
        RIOT_API_KEY: z.string().optional(),
        OVERLAY_KEY: z.string().optional(),
        PROFILE_DISCORD_WEBHOOK_URL: z.string().optional(),
        DO_SPACES_BUCKET: z.string().optional(),
        DO_SPACES_REGION: z.string().optional(),
        DO_SPACES_ENDPOINT: z.string().optional(),
        DO_SPACES_PUBLIC_URL: z.string().optional(),
        DO_SPACES_KEY: z.string().optional(),
        DO_SPACES_SECRET: z.string().optional(),
        // Optional second factor for admin login; a malformed one stops the API at startup, so the
        // deploy's health check rolls the release back instead of every login failing with a 500.
        ADMIN_TOTP_SECRET: z
            .string()
            .refine(decodesToTotpKey, 'ADMIN_TOTP_SECRET must be base32 that decodes to at least 16 bytes')
            .optional(),
    })
    .refine((env) => env.NODE_ENV !== 'production' || env.JWT_SECRET !== EXAMPLE_JWT_SECRET, {
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET is the public .env.example value; generate one with openssl rand -base64 48',
    })

export type ApiEnv = z.infer<typeof apiEnvSchema>

// Compose passes `${VAR}` as an empty string when the variable is missing from the env file,
// so an empty value has to mean "not set" or every optional feature would look configured.
export function parseApiEnv(source: Record<string, string | undefined>): ApiEnv {
    const result = apiEnvSchema.safeParse(Object.fromEntries(Object.entries(source).filter(([, value]) => value !== '')))
    if (!result.success) throw new Error(`Invalid API environment:\n${z.prettifyError(result.error)}`)
    return result.data
}

export function usesExampleJwtSecret(parsed: Pick<ApiEnv, 'JWT_SECRET'>): boolean {
    return parsed.JWT_SECRET === EXAMPLE_JWT_SECRET
}

export const env = parseApiEnv(process.env)
