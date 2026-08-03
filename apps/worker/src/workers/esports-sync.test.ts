import { describe, expect, test } from 'bun:test'
import { buildSocialLink } from './esports-sync.ts'

describe('buildSocialLink', () => {
    // Regression: Cargo sends fully numeric handles as JSON numbers, which crashed
    // the player sync with "val.startsWith is not a function" and dropped those
    // players entirely.
    test('accepts numeric handles from Cargo', () => {
        expect(buildSocialLink(5287052, 'https://x.com/')).toBe('https://x.com/5287052')
        expect(buildSocialLink(1813424, 'https://reddit.com/user/')).toBe('https://reddit.com/user/1813424')
    })

    test('prefixes a plain handle', () => {
        expect(buildSocialLink('INTERNETHULK', 'https://x.com/')).toBe('https://x.com/INTERNETHULK')
    })

    test('leaves an absolute url alone', () => {
        expect(buildSocialLink('https://twitch.tv/foo', 'https://x.com/')).toBe('https://twitch.tv/foo')
    })

    test('returns the value unchanged when there is no prefix', () => {
        expect(buildSocialLink('some-handle')).toBe('some-handle')
    })

    test('treats empty, whitespace, null and undefined as absent', () => {
        expect(buildSocialLink('')).toBeNull()
        expect(buildSocialLink('   ')).toBeNull()
        expect(buildSocialLink(null)).toBeNull()
        expect(buildSocialLink(undefined)).toBeNull()
    })

    test('trims surrounding whitespace before prefixing', () => {
        expect(buildSocialLink('  handle  ', 'https://x.com/')).toBe('https://x.com/handle')
    })
})
