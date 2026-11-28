import { describe, expect, test } from 'bun:test'

import {
    getChampionSplash,
    getPlayerHeroImage,
    getPlayerImage,
    getRankImage,
    getTeamLogo,
} from './images.ts'

describe('getPlayerHeroImage', () => {
    test('asks for a thumbnail wide enough for the hero card on a high-density phone', () => {
        const photo =
            'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png'
        expect(getPlayerHeroImage(photo)).toBe(
            `${photo}/revision/latest/scale-to-width-down/640`
        )
    })
})

describe('getChampionSplash', () => {
    test("builds Data Dragon's unversioned splash URL, so the web server can build it too", () => {
        expect(getChampionSplash('Ahri')).toBe(
            'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg'
        )
        expect(getChampionSplash('Fiddlesticks')).toBe(
            'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/FiddleSticks_0.jpg'
        )
    })
})

describe('getPlayerImage', () => {
    const photo =
        'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/2/26/BOOM_Mrozku_2026_Split_1.png'

    test('asks the wiki CDN for a thumbnail instead of the full-size upload', () => {
        expect(getPlayerImage(photo, 96)).toBe(
            `${photo}/revision/latest/scale-to-width-down/96`
        )
    })

    test('defaults to a thumbnail wide enough for avatars on a high-density screen', () => {
        expect(getPlayerImage(photo)).toBe(
            `${photo}/revision/latest/scale-to-width-down/256`
        )
    })

    test('scales a pinned revision and keeps its cache-busting query', () => {
        const pinned = `${photo}/revision/latest?cb=20260112184526`
        expect(getPlayerImage(pinned, 64)).toBe(
            `${photo}/revision/latest/scale-to-width-down/64?cb=20260112184526`
        )
    })

    test('leaves an already-scaled wiki image alone', () => {
        const scaled = `${photo}/revision/latest/scale-to-width-down/40?cb=1`
        expect(getPlayerImage(scaled, 96)).toBe(scaled)
    })

    test('leaves images from other hosts untouched', () => {
        const own =
            'https://prosbasev2.fra1.digitaloceanspaces.com/players/faker.webp'
        expect(getPlayerImage(own, 96)).toBe(own)
    })

    test('falls back to the ghost silhouette without a photo', () => {
        expect(getPlayerImage(null)).toContain('ghost-player.webp')
    })
})

describe('getTeamLogo', () => {
    test('resizes wiki logos and keeps an empty value empty', () => {
        const logo =
            'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/6/61/Fnaticlogo_profile.png'
        expect(getTeamLogo(logo, 64)).toBe(
            `${logo}/revision/latest/scale-to-width-down/64`
        )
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
