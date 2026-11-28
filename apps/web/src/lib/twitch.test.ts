import { describe, expect, test } from 'bun:test'

import { twitchEmbedUrl, twitchUsername } from './twitch.ts'

describe('twitchEmbedUrl', () => {
    test('embeds the channel for the page it is shown on', () => {
        expect(twitchEmbedUrl('faker', 'prosbase.com')).toBe(
            'https://player.twitch.tv/?channel=faker&parent=prosbase.com'
        )
    })

    test('keeps a crafted channel name inside its own parameter', () => {
        const url = new URL(
            twitchEmbedUrl('x&parent=evil.example', 'prosbase.com')
        )
        expect(url.searchParams.get('channel')).toBe('x&parent=evil.example')
        expect(url.searchParams.getAll('parent')).toEqual(['prosbase.com'])
    })
})

describe('twitchUsername', () => {
    test('reads the channel from a Twitch link', () => {
        expect(twitchUsername('https://www.twitch.tv/faker')).toBe('faker')
        expect(twitchUsername('https://twitch.tv/faker/videos')).toBe('faker')
        expect(twitchUsername('https://m.twitch.tv/faker')).toBe('faker')
    })

    test('ignores hosts that only contain twitch.tv', () => {
        expect(
            twitchUsername('https://twitch.tv.evil.example/faker')
        ).toBeNull()
        expect(twitchUsername('https://nottwitch.tv/faker')).toBeNull()
    })

    test('is null without a link, a channel or a URL', () => {
        expect(twitchUsername(null)).toBeNull()
        expect(twitchUsername('https://www.twitch.tv/')).toBeNull()
        expect(twitchUsername('twitch faker')).toBeNull()
    })
})
