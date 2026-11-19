import { createHash, timingSafeEqual } from 'node:crypto'
import type { Context, Next } from 'hono'
import { getCookie } from 'hono/cookie'
import { TOKEN_TTL_SECONDS, createToken, verifyToken } from '../lib/admin-token.ts'
import { redis } from '../redis.ts'

export const ADMIN_COOKIE = 'admin_token'

function requiredEnv(name: string): string {
    const value = process.env[name]
    if (!value) throw new Error(`${name} environment variable is required`)
    return value
}

const ADMIN_PASSWORD = requiredEnv('ADMIN_PASSWORD')
const JWT_SECRET = requiredEnv('JWT_SECRET')

function sha256(value: string) {
    return createHash('sha256').update(value).digest()
}

// Hashing first gives both sides the same length, which timingSafeEqual requires.
export function matchesSecret(candidate: string, secret: string): boolean {
    return timingSafeEqual(sha256(candidate), sha256(secret))
}

export function isAdminPassword(candidate: string): boolean {
    return matchesSecret(candidate, ADMIN_PASSWORD)
}

export function createAdminToken(): Promise<string> {
    return createToken(JWT_SECRET)
}

// Logged-out tokens are remembered on the main Redis, not the cache one: an evicted entry
// would bring a revoked token back to life.
function revokedKey(token: string) {
    return `admin:revoked:${sha256(token).toString('hex')}`
}

export async function verifyAdminToken(token: string): Promise<boolean> {
    if (!(await verifyToken(JWT_SECRET, token))) return false
    return (await redis.get(revokedKey(token))) === null
}

// Only tokens we signed are stored, so the list cannot be filled with junk. The entry
// outlives the token's own expiry, after which it is no longer needed.
export async function revokeAdminToken(token: string) {
    if (!(await verifyToken(JWT_SECRET, token))) return
    await redis.set(revokedKey(token), '1', 'EX', TOKEN_TTL_SECONDS)
}

export function adminTokenFrom(c: Context): string | undefined {
    return getCookie(c, ADMIN_COOKIE) || c.req.header('Authorization')?.replace('Bearer ', '')
}

export async function adminAuth(c: Context, next: Next) {
    const token = adminTokenFrom(c)

    if (!token) {
        return c.json({ error: 'Unauthorized' }, 401)
    }

    const isValid = await verifyAdminToken(token)

    if (!isValid) {
        return c.json({ error: 'Invalid or expired token' }, 401)
    }

    await next()
}
