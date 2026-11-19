import { createHash, timingSafeEqual } from 'node:crypto'
import type { Context, Next } from 'hono'
import { getCookie } from 'hono/cookie'
import { Secret, TOTP } from 'otpauth'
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

// Read on each call rather than at startup so the second factor can be switched on or off by
// changing the env file and restarting, without a code change. It stays optional so the web
// panel and the desktop app can learn to send a code before any login requires one.
function adminAuthenticator(): TOTP | null {
    const value = process.env.ADMIN_TOTP_SECRET
    if (!value) return null

    // The base32 decoder drops spaces and stray bits, so " " or "A" would quietly become an
    // empty key that anyone can compute codes for.
    const secret = Secret.fromBase32(value)
    if (secret.bytes.length < 16) throw new Error('ADMIN_TOTP_SECRET must decode to at least 16 bytes')
    return new TOTP({ issuer: 'Prosbase', label: 'admin', secret })
}

// A malformed secret would fail every login with a 500; failing at startup instead makes
// the deploy's health check roll the release back. The log line shows a lost env value.
console.log(`[Admin] Second factor ${adminAuthenticator() ? 'required' : 'off'} for admin login`)

export function isAdminCodeRequired(): boolean {
    return adminAuthenticator() !== null
}

// Wrong codes only come from someone who already has the password, so a handful is enough
// to stop guessing: about three codes are valid at any moment, and the 100 shared password
// failures per window would otherwise give a guesser real odds over a day.
const WRONG_CODE_LIMIT = 10
const WRONG_CODE_WINDOW_SECONDS = 15 * 60
const WRONG_CODES_KEY = 'admin:totp-wrong'

export async function adminCodesLocked(): Promise<boolean> {
    if (!adminAuthenticator()) return false
    return Number((await redis.get(WRONG_CODES_KEY)) ?? 0) >= WRONG_CODE_LIMIT
}

// One period either side covers a phone clock that is slightly off. Each accepted period is
// remembered until it can no longer validate, so a code that was seen cannot log in twice.
// The attempt is counted before the code is checked: requests sent at once all pass the lock
// check above together, and counting first still gives the burst only WRONG_CODE_LIMIT tries.
export async function acceptsAdminCode(code: string | undefined): Promise<boolean> {
    const authenticator = adminAuthenticator()
    if (!authenticator) return true

    const attempt = await redis.incr(WRONG_CODES_KEY)
    if (attempt === 1) await redis.expire(WRONG_CODES_KEY, WRONG_CODE_WINDOW_SECONDS)
    if (attempt > WRONG_CODE_LIMIT) return false

    const now = Date.now()
    const delta = code ? authenticator.validate({ token: code, timestamp: now, window: 1 }) : null
    if (delta === null) return false

    const period = authenticator.counter({ timestamp: now }) + delta
    if ((await redis.set(`admin:totp-used:${period}`, '1', 'EX', authenticator.period * 3, 'NX')) !== 'OK') return false

    await redis.decr(WRONG_CODES_KEY)
    return true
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
