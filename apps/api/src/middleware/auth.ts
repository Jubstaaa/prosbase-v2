import { createHash, timingSafeEqual } from 'node:crypto'
import type { Context, Next } from 'hono'
import { getCookie } from 'hono/cookie'
import { createToken, verifyToken } from '../lib/admin-token.ts'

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
export function isAdminPassword(candidate: string): boolean {
    return timingSafeEqual(sha256(candidate), sha256(ADMIN_PASSWORD))
}

export function createAdminToken(): Promise<string> {
    return createToken(JWT_SECRET)
}

export function verifyAdminToken(token: string): Promise<boolean> {
    return verifyToken(JWT_SECRET, token)
}

export async function adminAuth(c: Context, next: Next) {
    const token = getCookie(c, ADMIN_COOKIE)
        || c.req.header('Authorization')?.replace('Bearer ', '')

    if (!token) {
        return c.json({ error: 'Unauthorized' }, 401)
    }

    const isValid = await verifyAdminToken(token)

    if (!isValid) {
        return c.json({ error: 'Invalid or expired token' }, 401)
    }

    await next()
}
