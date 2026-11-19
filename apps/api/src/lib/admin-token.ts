export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60

const SIGNATURE_PATTERN = /^[0-9a-f]{64}$/
const encoder = new TextEncoder()

function importKey(secret: string) {
    return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

export async function createToken(secret: string, now = Date.now()): Promise<string> {
    const payload = btoa(JSON.stringify({ role: 'admin', iat: now, exp: now + TOKEN_TTL_SECONDS * 1000 }))
    const signature = await crypto.subtle.sign('HMAC', await importKey(secret), encoder.encode(payload))

    return `${payload}.${Buffer.from(signature).toString('hex')}`
}

export async function verifyToken(secret: string, token: string, now = Date.now()): Promise<boolean> {
    const [payload, signature, ...rest] = token.split('.')
    if (!payload || !signature || rest.length > 0 || !SIGNATURE_PATTERN.test(signature)) return false

    const isAuthentic = await crypto.subtle.verify('HMAC', await importKey(secret), Buffer.from(signature, 'hex'), encoder.encode(payload))
    if (!isAuthentic) return false

    try {
        const { exp } = JSON.parse(atob(payload))
        return typeof exp === 'number' && exp >= now
    } catch {
        // createToken never signs a payload that fails to parse; for anything else, failing
        // closed is the answer an auth check owes.
        return false
    }
}
