import { describe, expect, test } from 'bun:test'
import { streamPlatform, twitchLogin } from './stream-links.ts'

describe('streamPlatform', () => {
    test.each([
        ['https://www.twitch.tv/faker', 'TWITCH'],
        ['twitch.tv/faker', 'TWITCH'],
        ['https://m.twitch.tv/faker', 'TWITCH'],
        ['https://kick.com/caedrel', 'KICK'],
        ['https://play.sooplive.co.kr/faker', 'SOOP'],
        ['http://afreecatv.com/faker', 'SOOP'],
        ['https://www.youtube.com/live/abc', 'YOUTUBE_LIVE'],
        ['youtube.com/@faker', 'YOUTUBE_LIVE'],
        ['https://www.douyu.com/123', 'DOUYU'],
        ['https://www.huya.com/123', 'HUYA'],
        ['https://live.bilibili.com/123', 'BILIBILI'],
    ])('%s is %s', (link, platform) => {
        expect(streamPlatform(link)).toBe(platform)
    })

    // The host decides: a link that only mentions a platform in its path or query is not on it.
    test.each(['https://example.com/?ref=twitch.tv', 'https://notkick.com/faker', 'https://www.youtube.com/watch?v=abc', 'faker'])(
        '%s is a generic stream link',
        (link) => {
            expect(streamPlatform(link)).toBe('STREAM')
        },
    )
})

describe('twitchLogin', () => {
    test.each([
        ['https://www.twitch.tv/Faker', 'faker'],
        ['twitch.tv/faker/videos', 'faker'],
        ['https://twitch.tv/faker?ref=x', 'faker'],
        ['Faker', 'faker'],
    ])('%s is the login %s', (link, login) => {
        expect(twitchLogin(link)).toBe(login)
    })

    test.each(['https://kick.com/faker', 'https://twitch.tv/', 'not a login!'])('%s has no Twitch login', (link) => {
        expect(twitchLogin(link)).toBeNull()
    })
})
