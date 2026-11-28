import type { Context, Next } from 'hono'

import { getCookie } from 'hono/cookie'
import { createHash, timingSafeEqual } from 'node:crypto'
import { Secret, TOTP } from 'otpauth'

import { env, usesExampleJwtSecret } from '../env.ts'
import { createToken, verifyToken } from '../lib/admin-token.ts'
import { UnauthorizedError } from '../lib/errors.ts'
import { createLogger } from '../logger.ts'
import { redis } from '../redis.ts'

const log = createLogger('admin')

export const ADMIN_COOKIE = 'admin_token'

const { ADMIN_PASSWORD, JWT_SECRET, SITE_URL } = env
const TOKEN_KEY = { audience: SITE_URL, secret: JWT_SECRET }

export function isAdminPassword(candidate: string): boolean {
    return matchesSecret(candidate, ADMIN_PASSWORD)
}

export function matchesSecret(candidate: string, secret: string): boolean {
    return timingSafeEqual(sha256(candidate), sha256(secret))
}

function adminAuthenticator(): null | TOTP {
    const value = env.ADMIN_TOTP_SECRET
    if (!value) return null
    return new TOTP({
        issuer: 'Prosbase',
        label: 'admin',
        secret: Secret.fromBase32(value),
    })
}

function sha256(value: string) {
    return createHash('sha256').update(value).digest()
}

if (usesExampleJwtSecret(env))
    log.warn(
        'JWT_SECRET is the public .env.example value; fine for local dev, never for a shared stack'
    )

log.info(
    `Second factor ${adminAuthenticator() ? 'required' : 'off'} for admin login`
)

export function isAdminCodeRequired(): boolean {
    return adminAuthenticator() !== null
}

const WRONG_CODE_LIMIT = 10
const WRONG_CODE_WINDOW_SECONDS = 15 * 60
const WRONG_CODES_KEY = 'admin:totp-wrong'

export async function acceptsAdminCode(
    code: string | undefined
): Promise<boolean> {
    const authenticator = adminAuthenticator()
    if (!authenticator) return true

    const attempt = await redis.incr(WRONG_CODES_KEY)
    if (attempt === 1)
        await redis.expire(WRONG_CODES_KEY, WRONG_CODE_WINDOW_SECONDS)
    if (attempt > WRONG_CODE_LIMIT) return false

    const now = Date.now()
    const delta = code
        ? authenticator.validate({ timestamp: now, token: code, window: 1 })
        : null
    if (delta === null) return false

    const period = authenticator.counter({ timestamp: now }) + delta
    if (
        (await redis.set(
            `admin:totp-used:${period}`,
            '1',
            'EX',
            authenticator.period * 3,
            'NX'
        )) !== 'OK'
    )
        return false

    await redis.decr(WRONG_CODES_KEY)
    return true
}

export async function adminAuth(c: Context, next: Next) {
    const token = adminTokenFrom(c)

    if (!token) throw new UnauthorizedError('Unauthorized')
    if (!(await verifyAdminToken(token)))
        throw new UnauthorizedError('Invalid or expired token')

    await next()
}

export async function adminCodesLocked(): Promise<boolean> {
    if (!adminAuthenticator()) return false
    return Number((await redis.get(WRONG_CODES_KEY)) ?? 0) >= WRONG_CODE_LIMIT
}

export function adminTokenFrom(c: Context): string | undefined {
    return (
        getCookie(c, ADMIN_COOKIE) ||
        c.req.header('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]
    )
}

export function createAdminToken(): Promise<string> {
    return createToken(TOKEN_KEY)
}

export async function revokeAdminToken(token: string) {
    const claims = await verifyToken(TOKEN_KEY, token)
    if (!claims) return
    const remainingSeconds = Math.max(
        1,
        claims.exp - Math.floor(Date.now() / 1000)
    )
    await redis.set(revokedKey(claims.jti), '1', 'EX', remainingSeconds)
}

export async function verifyAdminToken(token: string): Promise<boolean> {
    const claims = await verifyToken(TOKEN_KEY, token)
    if (!claims) return false
    return (await redis.get(revokedKey(claims.jti))) === null
}

function revokedKey(jti: string) {
    return `admin:revoked:${jti}`
}
