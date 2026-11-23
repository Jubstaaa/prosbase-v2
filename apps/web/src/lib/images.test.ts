import { describe, expect, test } from 'bun:test'

import { getChampionSplash, getPlayerHeroImage, getPlayerImage, getRankImage, getTeamLogo } from './images.ts'

describe('getPlayerHeroImage', () => {
    test("serves a thumbnail wide enough for the hero card on a high-density phone from the site's own origin", () => {
        const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png'
        expect(getPlayerHeroImage(photo)).toBe('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w640.webp')
    })
})

describe('getChampionSplash', () => {
    test('serves the splash of a champion the site knows from its own origin', () => {
        expect(getChampionSplash('Ahri')).toBe('/img/splash/Ahri_0.webp')
        expect(getChampionSplash('Fiddlesticks')).toBe('/img/splash/Fiddlesticks_0.webp')
    })

    test("falls back to Data Dragon's unversioned splash for a champion released since the list was made", () => {
        expect(getChampionSplash('Newchamp')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Newchamp_0.jpg')
    })
})

describe('getPlayerImage', () => {
    const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/2/26/BOOM_Mrozku_2026_Split_1.png'
    const proxied = '/img/fandom/2/26/BOOM_Mrozku_2026_Split_1.png'

    test('serves a thumbnail from the site instead of the full-size upload on the wiki CDN', () => {
        expect(getPlayerImage(photo, 96)).toBe(`${proxied}/w96.webp`)
    })

    test('defaults to a thumbnail wide enough for avatars on a high-density screen', () => {
        expect(getPlayerImage(photo)).toBe(`${proxied}/w256.webp`)
    })

    test('keeps the cache-busting query of a pinned revision', () => {
        expect(getPlayerImage(`${photo}/revision/latest?cb=20260112184526`, 64)).toBe(`${proxied}/w64.webp?cb=20260112184526`)
    })

    test('rescales an image stored already scaled', () => {
        expect(getPlayerImage(`${photo}/revision/latest/scale-to-width-down/40?cb=20260112184526`, 96)).toBe(
            `${proxied}/w96.webp?cb=20260112184526`,
        )
    })

    // Fandom still resizes what the site cannot proxy, rather than send a 500 KB original.
    test("falls back to Fandom's own thumbnail for a wiki upload the site does not proxy", () => {
        const odd = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/2/26/A&B_Player.png'
        expect(getPlayerImage(odd, 96)).toBe(`${odd}/revision/latest/scale-to-width-down/96`)
        expect(getTeamLogo(`${odd}/revision/latest?cb=1`, 64)).toBe(`${odd}/revision/latest/scale-to-width-down/64?cb=1`)
        expect(getPlayerImage(`${odd}/revision/latest/scale-to-width-down/40`, 96)).toBe(`${odd}/revision/latest/scale-to-width-down/40`)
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
    test('serves wiki logos resized from the site and keeps an empty value empty', () => {
        const logo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/6/61/Fnaticlogo_profile.png'
        expect(getTeamLogo(logo, 64)).toBe('/img/fandom/6/61/Fnaticlogo_profile.png/w64.webp')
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
