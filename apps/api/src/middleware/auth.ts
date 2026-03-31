import type { Context, Next } from 'hono'
import { getCookie } from 'hono/cookie'

const IS_PRODUCTION = process.env.NODE_ENV === 'production'

if (IS_PRODUCTION && !process.env.ADMIN_PASSWORD) {
    throw new Error('ADMIN_PASSWORD environment variable is required in production')
}
if (IS_PRODUCTION && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required in production')
}

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD
const JWT_SECRET = process.env.JWT_SECRET

export function getAdminPassword(): string {
    if (!ADMIN_PASSWORD) {
        throw new Error('ADMIN_PASSWORD environment variable is required')
    }

    return ADMIN_PASSWORD
}

export function getJwtSecret(): string {
    if (!JWT_SECRET) {
        throw new Error('JWT_SECRET environment variable is required')
    }

    return JWT_SECRET
}

export async function createToken(): Promise<string> {
    const payload = {
        role: 'admin',
        iat: Date.now(),
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
    }

    const encoder = new TextEncoder()
    const data = encoder.encode(JSON.stringify(payload))
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(JWT_SECRET + JSON.stringify(payload)))
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    const signature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

    return btoa(JSON.stringify(payload)) + '.' + signature
}

export async function verifyToken(token: string): Promise<boolean> {
    try {
        const [payloadB64, signature] = token.split('.')
        if (!payloadB64 || !signature) return false

        const payload = JSON.parse(atob(payloadB64))

        if (payload.exp < Date.now()) return false

        const encoder = new TextEncoder()
        const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(JWT_SECRET + JSON.stringify(payload)))
        const hashArray = Array.from(new Uint8Array(hashBuffer))
        const expectedSignature = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

        return signature === expectedSignature
    } catch {
        return false
    }
}

export async function adminAuth(c: Context, next: Next) {
    const token = getCookie(c, 'admin_token')
        || c.req.header('Authorization')?.replace('Bearer ', '')

    if (!token) {
        return c.json({ error: 'Unauthorized' }, 401)
    }

    const isValid = await verifyToken(token)

    if (!isValid) {
        return c.json({ error: 'Invalid or expired token' }, 401)
    }

    await next()
}
