import { describe, expect, test } from 'bun:test'

import {
    extractYoutubeId,
    formatDateTime,
    formatDuration,
    formatRank,
    getPlayerImage,
    getRankImage,
    getTeamLogo,
    timeAgo,
} from './utils.ts'

describe('timeAgo', () => {
    const now = new Date('2026-11-19T12:00:00Z')
    const ago = (seconds: number) => timeAgo(new Date(now.getTime() - seconds * 1000), now)

    test('reads "just now" for the first minute', () => {
        expect(ago(0)).toBe('just now')
        expect(ago(59)).toBe('just now')
    })

    test('counts whole minutes, hours and days in the short form', () => {
        expect(ago(60)).toBe('1m ago')
        expect(ago(59 * 60 + 59)).toBe('59m ago')
        expect(ago(3600)).toBe('1h ago')
        expect(ago(23 * 3600 + 3599)).toBe('23h ago')
        expect(ago(86400)).toBe('1d ago')
        expect(ago(6 * 86400 + 86399)).toBe('6d ago')
    })

    test('falls back to the date after a week', () => {
        const then = new Date(now.getTime() - 7 * 86400 * 1000)
        expect(timeAgo(then, now)).toBe(then.toLocaleDateString())
    })

    test('accepts an ISO string', () => {
        expect(timeAgo('2026-11-19T11:55:00Z', now)).toBe('5m ago')
    })
})

describe('formatDuration', () => {
    test('shows minutes and zero-padded seconds', () => {
        expect(formatDuration(0)).toBe('0:00')
        expect(formatDuration(65)).toBe('1:05')
        expect(formatDuration(32 * 60 + 9)).toBe('32:09')
    })

    test('keeps counting minutes past the hour, as a game clock does', () => {
        expect(formatDuration(75 * 60)).toBe('75:00')
    })
})

describe('formatDateTime', () => {
    test('formats a date and time in US English', () => {
        const value = new Date(2026, 10, 19, 14, 5)
        expect(formatDateTime(value)).toBe(
            value.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        )
    })

    test('accepts an ISO string and a timestamp', () => {
        const value = new Date(2026, 10, 19, 14, 5)
        expect(formatDateTime(value.toISOString())).toBe(formatDateTime(value))
        expect(formatDateTime(value.getTime())).toBe(formatDateTime(value))
    })
})

describe('formatRank', () => {
    test('drops the placeholder division of apex tiers', () => {
        expect(formatRank('CHALLENGER I')).toBe('Challenger')
        expect(formatRank('GRANDMASTER I')).toBe('Grandmaster')
        expect(formatRank('MASTER I')).toBe('Master')
    })

    test('keeps the division below Master', () => {
        expect(formatRank('DIAMOND II')).toBe('Diamond II')
        expect(formatRank('EMERALD IV')).toBe('Emerald IV')
    })

    test('handles missing ranks', () => {
        expect(formatRank(null)).toBe('Unranked')
    })
})

describe('extractYoutubeId', () => {
    test('reads watch, short and shorts links', () => {
        expect(extractYoutubeId('https://www.youtube.com/watch?v=abc123&t=42s')).toBe('abc123')
        expect(extractYoutubeId('https://youtu.be/abc123?t=42')).toBe('abc123')
        expect(extractYoutubeId('https://www.youtube.com/shorts/abc123')).toBe('abc123')
    })

    test('returns null when there is no id', () => {
        expect(extractYoutubeId('https://youtu.be/')).toBeNull()
        expect(extractYoutubeId('not a url')).toBeNull()
    })
})

describe('getPlayerImage', () => {
    const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/2/26/BOOM_Mrozku_2026_Split_1.png'

    test('asks the wiki CDN for a thumbnail instead of the full-size upload', () => {
        expect(getPlayerImage(photo, 96)).toBe(`${photo}/revision/latest/scale-to-width-down/96`)
    })

    test('defaults to a thumbnail wide enough for avatars on a high-density screen', () => {
        expect(getPlayerImage(photo)).toBe(`${photo}/revision/latest/scale-to-width-down/256`)
    })

    test('scales a pinned revision and keeps its cache-busting query', () => {
        const pinned = `${photo}/revision/latest?cb=20260112184526`
        expect(getPlayerImage(pinned, 64)).toBe(`${photo}/revision/latest/scale-to-width-down/64?cb=20260112184526`)
    })

    test('leaves an already-scaled wiki image alone', () => {
        const scaled = `${photo}/revision/latest/scale-to-width-down/40?cb=1`
        expect(getPlayerImage(scaled, 96)).toBe(scaled)
    })

    test('leaves images from other hosts untouched', () => {
        const own = 'https://prosbasev2.fra1.digitaloceanspaces.com/players/faker.webp'
        expect(getPlayerImage(own, 96)).toBe(own)
    })

    test('falls back to the ghost silhouette without a photo', () => {
        expect(getPlayerImage(null)).toContain('ghost-player.webp')
    })
})

describe('getTeamLogo', () => {
    test('resizes wiki logos and keeps an empty value empty', () => {
        const logo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/6/61/Fnaticlogo_profile.png'
        expect(getTeamLogo(logo, 64)).toBe(`${logo}/revision/latest/scale-to-width-down/64`)
        expect(getTeamLogo(null)).toBe('')
    })
})

describe('getRankImage', () => {
    test("serves the tier's emblem from the site itself, whatever the division", () => {
        expect(getRankImage('GOLD II')).toBe('/ranks/gold.webp')
        expect(getRankImage('CHALLENGER I')).toBe('/ranks/challenger.webp')
        expect(getRankImage('grandmaster')).toBe('/ranks/grandmaster.webp')
    })

    test('shows the unranked emblem without a rank or for a tier it does not know', () => {
        expect(getRankImage(null)).toBe('/ranks/unranked.webp')
        expect(getRankImage('')).toBe('/ranks/unranked.webp')
        expect(getRankImage('WOOD IV')).toBe('/ranks/unranked.webp')
    })
})
