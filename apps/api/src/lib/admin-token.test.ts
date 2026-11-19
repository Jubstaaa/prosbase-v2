import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { decode, sign } from 'hono/jwt'
import { TOKEN_TTL_SECONDS, createToken, verifyToken } from './admin-token.ts'

const SECRET = 'test-secret'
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
        const token = await createToken(SECRET, NOW)

        expect(await verifyToken(SECRET, token)).toMatchObject({ role: 'admin', exp: NOW_SECONDS + TOKEN_TTL_SECONDS })
    })

    test('is an HS256 JWT whose iat and exp are in seconds and whose jti is unique', async () => {
        const first = decode(await createToken(SECRET, NOW))
        const second = decode(await createToken(SECRET, NOW))

        expect(first.header).toEqual({ alg: 'HS256', typ: 'JWT' })
        expect(first.payload).toEqual({ role: 'admin', jti: expect.any(String), iat: NOW_SECONDS, exp: NOW_SECONDS + TOKEN_TTL_SECONDS })
        expect(first.payload.jti).not.toBe(second.payload.jti)
    })

    test('rejects a token signed with another secret', async () => {
        setSystemTime(NOW)
        expect(await verifyToken(SECRET, await createToken('other-secret', NOW))).toBeNull()
    })

    test('rejects a tampered signature', async () => {
        setSystemTime(NOW)
        const [header, payload, signature] = (await createToken(SECRET, NOW)).split('.')
        const flipped = (signature![0] === 'A' ? 'B' : 'A') + signature!.slice(1)

        expect(await verifyToken(SECRET, `${header}.${payload}.${flipped}`)).toBeNull()
    })

    test('rejects a tampered payload', async () => {
        setSystemTime(NOW)
        const [header, , signature] = (await createToken(SECRET, NOW)).split('.')
        const forged = encodeSegment({ role: 'admin', jti: 'forged', iat: NOW_SECONDS, exp: NOW_SECONDS * 2 })

        expect(await verifyToken(SECRET, `${header}.${forged}.${signature}`)).toBeNull()
    })

    test('rejects an unsigned token', async () => {
        setSystemTime(NOW)
        const payload = encodeSegment({ role: 'admin', jti: 'x', iat: NOW_SECONDS, exp: NOW_SECONDS + 60 })

        expect(await verifyToken(SECRET, `${encodeSegment({ alg: 'none', typ: 'JWT' })}.${payload}.`)).toBeNull()
    })

    test('expires after the token lifetime', async () => {
        const token = await createToken(SECRET, NOW)

        setSystemTime(NOW + (TOKEN_TTL_SECONDS - 1) * 1000)
        expect(await verifyToken(SECRET, token)).not.toBeNull()

        setSystemTime(NOW + (TOKEN_TTL_SECONDS + 1) * 1000)
        expect(await verifyToken(SECRET, token)).toBeNull()
    })

    test('rejects a correctly signed token that is not an admin token', async () => {
        setSystemTime(NOW)
        const exp = NOW_SECONDS + 60

        expect(await verifyToken(SECRET, await sign({ role: 'viewer', jti: 'x', exp }, SECRET, 'HS256'))).toBeNull()
        expect(await verifyToken(SECRET, await sign({ role: 'admin', exp }, SECRET, 'HS256'))).toBeNull()
        expect(await verifyToken(SECRET, await sign({ role: 'admin', jti: 'x' }, SECRET, 'HS256'))).toBeNull()
    })

    test('rejects malformed tokens', async () => {
        for (const token of ['', 'no-dots', 'a.b', 'a.b.c', 'payload.0123abcd']) expect(await verifyToken(SECRET, token)).toBeNull()
    })
})
