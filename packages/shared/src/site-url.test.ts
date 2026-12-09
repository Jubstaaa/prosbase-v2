import { describe, expect, test } from 'bun:test'

import { normalizeSiteUrl } from './site-url.ts'

describe('normalizeSiteUrl', () => {
    test('falls back to the production site when unset or empty', () => {
        expect(normalizeSiteUrl(undefined)).toBe('https://prosbase.com')
        expect(normalizeSiteUrl('')).toBe('https://prosbase.com')
    })

    test('drops trailing slashes so appended paths do not double them', () => {
        expect(normalizeSiteUrl('https://preview.prosbase.com//')).toBe(
            'https://preview.prosbase.com'
        )
        expect(normalizeSiteUrl('http://localhost:5173')).toBe(
            'http://localhost:5173'
        )
    })

    test('trims long runs of slashes in linear time', () => {
        const slashes = '/'.repeat(100_000)
        const started = performance.now()
        expect(normalizeSiteUrl(`https://prosbase.com${slashes}x`)).toBe(
            `https://prosbase.com${slashes}x`
        )
        expect(performance.now() - started).toBeLessThan(100)
    })
})
