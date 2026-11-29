import { describe, expect, test } from 'bun:test'

import { extractYoutubeId } from './youtube.ts'

describe('extractYoutubeId', () => {
    test('reads watch, short and shorts links', () => {
        expect(
            extractYoutubeId('https://www.youtube.com/watch?v=abc123&t=42s')
        ).toBe('abc123')
        expect(extractYoutubeId('https://youtu.be/abc123?t=42')).toBe('abc123')
        expect(extractYoutubeId('https://www.youtube.com/shorts/abc123')).toBe(
            'abc123'
        )
    })

    test('returns null when there is no id', () => {
        expect(extractYoutubeId('https://youtu.be/')).toBeNull()
        expect(extractYoutubeId('not a url')).toBeNull()
    })
})
