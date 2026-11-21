import { describe, expect, test } from 'bun:test'
import { streamPlatform, twitchLogin } from './stream-links.ts'

// The player sync used to file links by substring. Links are upserted per (player, platform)
// and never deleted, so a link that moved platform would be stored twice: every host the old
// substrings caught must still land on the same platform.
function substringPlatform(url: string): string {
    if (url.includes('twitch.tv')) return 'TWITCH'
    if (url.includes('kick.com')) return 'KICK'
    if (url.includes('sooplive') || url.includes('afreecatv')) return 'SOOP'
    if (url.includes('youtube.com/live') || url.includes('youtube.com/@')) return 'YOUTUBE_LIVE'
    if (url.includes('douyu')) return 'DOUYU'
    if (url.includes('huya')) return 'HUYA'
    if (url.includes('bilibili')) return 'BILIBILI'
    return 'STREAM'
}

describe('streamPlatform', () => {
    test.each([
        'https://www.twitch.tv/faker',
        'twitch.tv/faker',
        'https://m.twitch.tv/faker',
        'https://clips.twitch.tv/SomeClip',
        'https://kick.com/caedrel',
        'https://www.kick.com/caedrel',
        'https://play.sooplive.co.kr/faker',
        'https://www.sooplive.com/faker',
        'http://afreecatv.com/faker',
        'https://play.afreecatv.com/faker',
        'https://www.youtube.com/live/abc',
        'youtube.com/@faker',
        'https://m.youtube.com/@faker',
        'https://www.douyu.com/123',
        'https://www.douyutv.com/123',
        'https://www.huya.com/123',
        'https://live.bilibili.com/123',
        'https://space.bilibili.com/123',
        'https://youtu.be/abc',
        'https://www.youtube.com/watch?v=abc',
        'https://chzzk.naver.com/live/abc',
        'faker',
    ])('%s stays on the platform the substring matching gave it', (link) => {
        expect(streamPlatform(link)).toBe(substringPlatform(link))
    })

    // The one deliberate difference: a platform named only in the path or query is not the host.
    test('a link that only mentions a platform in its query is a generic stream link', () => {
        expect(streamPlatform('https://example.com/?ref=twitch.tv')).toBe('STREAM')
    })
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
