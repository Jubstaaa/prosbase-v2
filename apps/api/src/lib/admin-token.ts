import { sign, verify } from 'hono/jwt'
import { z } from 'zod'

export const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60

const ALGORITHM = 'HS256'

export interface TokenKey {
    audience: string
    secret: string
}

const adminClaimsSchema = z.object({
    aud: z.string(),
    exp: z.number().int(),
    jti: z.string().min(1),
    role: z.literal('admin'),
})

export type AdminClaims = z.infer<typeof adminClaimsSchema>

export function createToken(
    { audience, secret }: TokenKey,
    now = Date.now()
): Promise<string> {
    const iat = Math.floor(now / 1000)
    return sign(
        {
            aud: audience,
            exp: iat + TOKEN_TTL_SECONDS,
            iat,
            jti: crypto.randomUUID(),
            role: 'admin',
        },
        secret,
        ALGORITHM
    )
}

export async function verifyToken(
    { audience, secret }: TokenKey,
    token: string
): Promise<AdminClaims | null> {
    try {
        const claims = adminClaimsSchema.safeParse(
            await verify(token, secret, ALGORITHM)
        )
        return claims.success && claims.data.aud === audience
            ? claims.data
            : null
    } catch {
        return null
    }
}
