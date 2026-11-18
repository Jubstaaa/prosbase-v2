import { describe, expect, test } from 'bun:test'

import { extractYoutubeId, formatRank, getPlayerImage, getTeamLogo } from './utils.ts'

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
