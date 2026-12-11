import { decode, sign } from 'hono/jwt'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { createToken, TOKEN_TTL_SECONDS, verifyToken } from './admin-token.ts'

const SECRET = 'test-secret-that-is-at-least-32-chars'
const KEY = { audience: 'https://prosbase.com', secret: SECRET }
const NOW = 1_700_000_000_000
const NOW_SECONDS = NOW / 1000

afterEach(() => {
    vi.useRealTimers()
})

function encodeSegment(value: object) {
    return Buffer.from(JSON.stringify(value)).toString('base64url')
}

describe('admin token', () => {
    test('a fresh token verifies with the secret that signed it', async () => {
        vi.setSystemTime(NOW)
        const token = await createToken(KEY, NOW)

        expect(await verifyToken(KEY, token)).toMatchObject({
            exp: NOW_SECONDS + TOKEN_TTL_SECONDS,
            role: 'admin',
        })
    })

    test('is an HS256 JWT whose iat and exp are in seconds and whose jti is unique', async () => {
        const first = decode(await createToken(KEY, NOW))
        const second = decode(await createToken(KEY, NOW))

        expect(first.header).toEqual({ alg: 'HS256', typ: 'JWT' })
        expect(first.payload).toEqual({
            aud: KEY.audience,
            exp: NOW_SECONDS + TOKEN_TTL_SECONDS,
            iat: NOW_SECONDS,
            jti: expect.any(String),
            role: 'admin',
        })
        expect(first.payload.jti).not.toBe(second.payload.jti)
    })

    test('rejects a token signed with another secret', async () => {
        vi.setSystemTime(NOW)
        expect(
            await verifyToken(
                KEY,
                await createToken(
                    { ...KEY, secret: 'another-secret-that-is-at-least-32' },
                    NOW
                )
            )
        ).toBeNull()
    })

    test('rejects a tampered signature', async () => {
        vi.setSystemTime(NOW)
        const [header, payload, signature] = (
            await createToken(KEY, NOW)
        ).split('.')
        const flipped =
            (signature!.startsWith('A') ? 'B' : 'A') + signature!.slice(1)

        expect(
            await verifyToken(KEY, `${header}.${payload}.${flipped}`)
        ).toBeNull()
    })

    test('rejects a tampered payload', async () => {
        vi.setSystemTime(NOW)
        const [header, , signature] = (await createToken(KEY, NOW)).split('.')
        const forged = encodeSegment({
            exp: NOW_SECONDS * 2,
            iat: NOW_SECONDS,
            jti: 'forged',
            role: 'admin',
        })

        expect(
            await verifyToken(KEY, `${header}.${forged}.${signature}`)
        ).toBeNull()
    })

    test('rejects an unsigned token', async () => {
        vi.setSystemTime(NOW)
        const payload = encodeSegment({
            exp: NOW_SECONDS + 60,
            iat: NOW_SECONDS,
            jti: 'x',
            role: 'admin',
        })

        expect(
            await verifyToken(
                KEY,
                `${encodeSegment({ alg: 'none', typ: 'JWT' })}.${payload}.`
            )
        ).toBeNull()
    })

    test('expires after the token lifetime', async () => {
        const token = await createToken(KEY, NOW)

        vi.setSystemTime(NOW + (TOKEN_TTL_SECONDS - 1) * 1000)
        expect(await verifyToken(KEY, token)).not.toBeNull()

        vi.setSystemTime(NOW + (TOKEN_TTL_SECONDS + 1) * 1000)
        expect(await verifyToken(KEY, token)).toBeNull()
    })

    test('rejects a correctly signed token that is not an admin token', async () => {
        vi.setSystemTime(NOW)
        const exp = NOW_SECONDS + 60

        expect(
            await verifyToken(
                KEY,
                await sign(
                    { aud: KEY.audience, exp, jti: 'x', role: 'viewer' },
                    SECRET,
                    'HS256'
                )
            )
        ).toBeNull()
        expect(
            await verifyToken(
                KEY,
                await sign(
                    { aud: KEY.audience, exp, role: 'admin' },
                    SECRET,
                    'HS256'
                )
            )
        ).toBeNull()
        expect(
            await verifyToken(
                KEY,
                await sign(
                    { aud: KEY.audience, jti: 'x', role: 'admin' },
                    SECRET,
                    'HS256'
                )
            )
        ).toBeNull()
    })

    test('rejects malformed tokens', async () => {
        for (const token of ['', 'no-dots', 'a.b', 'a.b.c', 'payload.0123abcd'])
            expect(await verifyToken(KEY, token)).toBeNull()
    })

    test('a token issued for another site is refused', async () => {
        const previewToken = await createToken(
            { ...KEY, audience: 'https://preview.prosbase.com' },
            NOW
        )
        vi.setSystemTime(NOW)

        expect(await verifyToken(KEY, previewToken)).toBeNull()
    })

    test('refuses the pre-JWT token format and other algorithms', async () => {
        vi.setSystemTime(NOW)
        const exp = NOW_SECONDS + 60
        const legacy = `${Buffer.from(JSON.stringify({ exp: NOW + 60_000, role: 'admin' })).toString('base64')}.${'ab'.repeat(32)}`

        expect(await verifyToken(KEY, legacy)).toBeNull()
        expect(
            await verifyToken(
                KEY,
                await sign(
                    { aud: KEY.audience, exp, jti: 'x', role: 'admin' },
                    SECRET,
                    'HS512'
                )
            )
        ).toBeNull()
    })
})
