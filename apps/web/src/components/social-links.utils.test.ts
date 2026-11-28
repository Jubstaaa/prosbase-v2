import { describe, expect, test } from 'bun:test'

import { toSocialUrl } from './social-links.utils.ts'

describe('toSocialUrl', () => {
    test('keeps full URLs', () => {
        expect(toSocialUrl('https://x.com/Faker')).toBe('https://x.com/Faker')
        expect(toSocialUrl('http://twitch.tv/foo')).toBe('http://twitch.tv/foo')
    })

    test('adds the scheme to a web address without one', () => {
        expect(toSocialUrl('www.youtube.com/@HusumLOL')).toBe(
            'https://www.youtube.com/@HusumLOL'
        )
        expect(toSocialUrl('linkedin.com/in/bruno-pereira')).toBe(
            'https://linkedin.com/in/bruno-pereira'
        )
    })

    test('treats a bare handle as something to copy', () => {
        expect(toSocialUrl('martn4110')).toBeNull()
        expect(toSocialUrl('Bernaa_lol')).toBeNull()
        expect(toSocialUrl('user.name')).toBeNull()
    })
})
