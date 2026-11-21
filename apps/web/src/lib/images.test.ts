import { describe, expect, test } from 'bun:test'

import { getChampionSplash, getPlayerHeroImage } from './images.ts'

describe('getPlayerHeroImage', () => {
    test('asks for a thumbnail wide enough for the hero card on a high-density phone', () => {
        const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png'
        expect(getPlayerHeroImage(photo)).toBe(`${photo}/revision/latest/scale-to-width-down/640`)
    })
})

describe('getChampionSplash', () => {
    test("builds Data Dragon's unversioned splash URL, so the web server can build it too", () => {
        expect(getChampionSplash('Ahri')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg')
        expect(getChampionSplash('Fiddlesticks')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/splash/FiddleSticks_0.jpg')
    })
})
