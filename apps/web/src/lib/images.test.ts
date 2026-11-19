import { describe, expect, test } from 'bun:test'

import { getPlayerHeroImage } from './images.ts'

describe('getPlayerHeroImage', () => {
    test('asks for a thumbnail wide enough for the hero card on a high-density phone', () => {
        const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png'
        expect(getPlayerHeroImage(photo)).toBe(`${photo}/revision/latest/scale-to-width-down/640`)
    })
})
