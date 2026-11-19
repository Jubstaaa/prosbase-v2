import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { decode, sign } from 'hono/jwt'
import { TOKEN_TTL_SECONDS, createToken, verifyToken } from './admin-token.ts'

const SECRET = 'test-secret-that-is-at-least-32-chars'
const KEY = { secret: SECRET, audience: 'https://prosbase.com' }
const NOW = 1_700_000_000_000
const NOW_SECONDS = NOW / 1000

afterEach(() => {
    setSystemTime()
})

function encodeSegment(value: object) {
    return Buffer.from(JSON.stringify(value)).toString('base64url')
}

describe('admin token', () => {
    test('a fresh token verifies with the secret that signed it', async () => {
        setSystemTime(NOW)
        const token = await createToken(KEY, NOW)

        expect(await verifyToken(KEY, token)).toMatchObject({ role: 'admin', exp: NOW_SECONDS + TOKEN_TTL_SECONDS })
    })

    test('is an HS256 JWT whose iat and exp are in seconds and whose jti is unique', async () => {
        const first = decode(await createToken(KEY, NOW))
        const second = decode(await createToken(KEY, NOW))

        expect(first.header).toEqual({ alg: 'HS256', typ: 'JWT' })
        expect(first.payload).toEqual({
            role: 'admin',
            aud: KEY.audience,
            jti: expect.any(String),
            iat: NOW_SECONDS,
            exp: NOW_SECONDS + TOKEN_TTL_SECONDS,
        })
        expect(first.payload.jti).not.toBe(second.payload.jti)
    })

    test('rejects a token signed with another secret', async () => {
        setSystemTime(NOW)
        expect(await verifyToken(KEY, await createToken({ ...KEY, secret: 'another-secret-that-is-at-least-32' }, NOW))).toBeNull()
    })

    test('rejects a tampered signature', async () => {
        setSystemTime(NOW)
        const [header, payload, signature] = (await createToken(KEY, NOW)).split('.')
        const flipped = (signature![0] === 'A' ? 'B' : 'A') + signature!.slice(1)

        expect(await verifyToken(KEY, `${header}.${payload}.${flipped}`)).toBeNull()
    })

    test('rejects a tampered payload', async () => {
        setSystemTime(NOW)
        const [header, , signature] = (await createToken(KEY, NOW)).split('.')
        const forged = encodeSegment({ role: 'admin', jti: 'forged', iat: NOW_SECONDS, exp: NOW_SECONDS * 2 })

        expect(await verifyToken(KEY, `${header}.${forged}.${signature}`)).toBeNull()
    })

    test('rejects an unsigned token', async () => {
        setSystemTime(NOW)
        const payload = encodeSegment({ role: 'admin', jti: 'x', iat: NOW_SECONDS, exp: NOW_SECONDS + 60 })

        expect(await verifyToken(KEY, `${encodeSegment({ alg: 'none', typ: 'JWT' })}.${payload}.`)).toBeNull()
    })

    test('expires after the token lifetime', async () => {
        const token = await createToken(KEY, NOW)

        setSystemTime(NOW + (TOKEN_TTL_SECONDS - 1) * 1000)
        expect(await verifyToken(KEY, token)).not.toBeNull()

        setSystemTime(NOW + (TOKEN_TTL_SECONDS + 1) * 1000)
        expect(await verifyToken(KEY, token)).toBeNull()
    })

    test('rejects a correctly signed token that is not an admin token', async () => {
        setSystemTime(NOW)
        const exp = NOW_SECONDS + 60

        expect(await verifyToken(KEY, await sign({ role: 'viewer', aud: KEY.audience, jti: 'x', exp }, SECRET, 'HS256'))).toBeNull()
        expect(await verifyToken(KEY, await sign({ role: 'admin', aud: KEY.audience, exp }, SECRET, 'HS256'))).toBeNull()
        expect(await verifyToken(KEY, await sign({ role: 'admin', aud: KEY.audience, jti: 'x' }, SECRET, 'HS256'))).toBeNull()
    })

    test('rejects malformed tokens', async () => {
        for (const token of ['', 'no-dots', 'a.b', 'a.b.c', 'payload.0123abcd']) expect(await verifyToken(KEY, token)).toBeNull()
    })

    test('a token issued for another site (e.g. preview) is refused', async () => {
        const previewToken = await createToken({ ...KEY, audience: 'https://preview.prosbase.com' }, NOW)
        setSystemTime(NOW)

        expect(await verifyToken(KEY, previewToken)).toBeNull()
    })

    // The deploy that introduced JWTs logs everyone out: the old `<base64 payload>.<hex hmac>` tokens
    // and anything signed with a different algorithm must come back as "not a valid token", never throw.
    test('refuses the pre-JWT token format and other algorithms', async () => {
        setSystemTime(NOW)
        const exp = NOW_SECONDS + 60
        const legacy = `${Buffer.from(JSON.stringify({ role: 'admin', exp: NOW + 60_000 })).toString('base64')}.${'ab'.repeat(32)}`

        expect(await verifyToken(KEY, legacy)).toBeNull()
        expect(await verifyToken(KEY, await sign({ role: 'admin', aud: KEY.audience, jti: 'x', exp }, SECRET, 'HS512'))).toBeNull()
    })
})
