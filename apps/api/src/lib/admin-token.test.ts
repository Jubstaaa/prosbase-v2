import { describe, expect, test } from 'bun:test'
import { TOKEN_TTL_SECONDS, createToken, verifyToken } from './admin-token.ts'

const SECRET = 'test-secret'
const NOW = 1_700_000_000_000

describe('admin token', () => {
    test('a fresh token verifies with the secret that signed it', async () => {
        const token = await createToken(SECRET, NOW)
        expect(await verifyToken(SECRET, token, NOW)).toBe(true)
    })

    test('keeps the base64(payload).hexSignature format', async () => {
        const [payload, signature] = (await createToken(SECRET, NOW)).split('.')
        expect(JSON.parse(atob(payload!))).toEqual({ role: 'admin', iat: NOW, exp: NOW + TOKEN_TTL_SECONDS * 1000 })
        expect(signature).toMatch(/^[0-9a-f]{64}$/)
    })

    test('rejects a token signed with another secret', async () => {
        const token = await createToken('other-secret', NOW)
        expect(await verifyToken(SECRET, token, NOW)).toBe(false)
    })

    test('rejects a tampered signature', async () => {
        const [payload, signature] = (await createToken(SECRET, NOW)).split('.')
        const flipped = (signature![0] === '0' ? '1' : '0') + signature!.slice(1)
        expect(await verifyToken(SECRET, `${payload}.${flipped}`, NOW)).toBe(false)
    })

    test('rejects a tampered payload', async () => {
        const [, signature] = (await createToken(SECRET, NOW)).split('.')
        const forged = btoa(JSON.stringify({ role: 'admin', iat: NOW, exp: NOW * 2 }))
        expect(await verifyToken(SECRET, `${forged}.${signature}`, NOW)).toBe(false)
    })

    test('expires after the token lifetime', async () => {
        const token = await createToken(SECRET, NOW)
        const lifetimeMs = TOKEN_TTL_SECONDS * 1000
        expect(await verifyToken(SECRET, token, NOW + lifetimeMs)).toBe(true)
        expect(await verifyToken(SECRET, token, NOW + lifetimeMs + 1)).toBe(false)
    })

    test('rejects malformed tokens', async () => {
        expect(await verifyToken(SECRET, '', NOW)).toBe(false)
        expect(await verifyToken(SECRET, 'no-signature', NOW)).toBe(false)
        expect(await verifyToken(SECRET, 'a.b.c', NOW)).toBe(false)
        expect(await verifyToken(SECRET, 'payload.nothex', NOW)).toBe(false)
    })
})
