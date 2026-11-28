import { sign, verify } from 'hono/jwt'
import { z } from 'zod'

export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60

// Pinned rather than read from the token header, so a token cannot pick a weaker algorithm.
const ALGORITHM = 'HS256'

// The audience is the site the token was issued for (SITE_URL), so a token from one environment
// (production, local development) is refused by the other even if they ever share a secret.
export interface TokenKey {
    secret: string
    audience: string
}

const adminClaimsSchema = z.object({
    role: z.literal('admin'),
    aud: z.string(),
    jti: z.string().min(1),
    exp: z.number().int(),
})

export type AdminClaims = z.infer<typeof adminClaimsSchema>

export function createToken({ secret, audience }: TokenKey, now = Date.now()): Promise<string> {
    const iat = Math.floor(now / 1000)
    return sign({ role: 'admin', aud: audience, jti: crypto.randomUUID(), iat, exp: iat + TOKEN_TTL_SECONDS }, secret, ALGORITHM)
}

// verify throws a different error for each way a token can be bad (malformed, forged,
// expired, wrong algorithm); for an auth check every one of them means the same thing.
export async function verifyToken({ secret, audience }: TokenKey, token: string): Promise<AdminClaims | null> {
    try {
        const claims = adminClaimsSchema.safeParse(await verify(token, secret, ALGORITHM))
        return claims.success && claims.data.aud === audience ? claims.data : null
    } catch {
        return null
    }
}
