import { describe, expect, test } from 'bun:test'

import { championSplashPath, fandomImagePath, IMAGE_UPSTREAM_ORIGINS, imageUpstream } from './image-proxy-paths.ts'

const WIKI = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'
const FAKER = `${WIKI}/5/5a/T1_Faker_2026_LCK_Cup.png`

describe('fandomImagePath', () => {
    test('serves a wiki upload from the site under its own path, ending in .webp so the edge caches it', () => {
        expect(fandomImagePath(FAKER, 256)).toBe('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w256.webp')
    })

    test('keeps the revision cache-buster, and only that, from a pinned upload', () => {
        expect(fandomImagePath(`${FAKER}/revision/latest?cb=20221015004607&format=original`, 640)).toBe(
            '/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w640.webp?cb=20221015004607',
        )
    })

    test('drops a cache-buster that is not a plain revision timestamp', () => {
        expect(fandomImagePath(`${FAKER}/revision/latest?cb=x1`, 64)).toBe('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w64.webp')
    })

    test('rescales an image stored already scaled to the width asked for', () => {
        expect(fandomImagePath(`${FAKER}/revision/latest/scale-to-width-down/40?cb=1`, 96)).toBe(
            '/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w96.webp?cb=1',
        )
    })

    test('rounds a width it does not serve up to the next one it does, and caps it at the largest', () => {
        expect(fandomImagePath(FAKER, 36)).toEndWith('/w64.webp')
        expect(fandomImagePath(FAKER, 200)).toEndWith('/w256.webp')
        expect(fandomImagePath(FAKER, 2000)).toEndWith('/w640.webp')
    })

    test('keeps a percent-encoded file name as it is', () => {
        expect(fandomImagePath(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png`, 256)).toBe(
            "/img/fandom/a/b3/Caf%C3%A9_(LoL)_Player's.png/w256.webp",
        )
    })

    test.each([
        ['another host', 'https://prosbasev2.fra1.digitaloceanspaces.com/players/faker.webp'],
        ['another wiki on the same host', 'https://static.wikia.nocookie.net/other_wiki/images/5/5a/A.png'],
        ['a path that is not an upload', `${WIKI}/5/5a/A.png/revision/42`],
        ['a hash directory out of range', `${WIKI}/g/5a/A.png`],
        ['an encoded slash in the file name', `${WIKI}/5/5a/a%2F..%2Fb.png`],
        ['a file type that is not an image', `${WIKI}/5/5a/A.html`],
        ['a character outside the file name set', `${WIKI}/5/5a/A&B.png`],
        ['not a URL at all', 'not a url'],
        ['plain http', 'http://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/A.png'],
    ])('has no path for %s', (_case, url) => {
        expect(fandomImagePath(url, 256)).toBeNull()
    })
})

describe('championSplashPath', () => {
    test("serves a known champion's base splash from the site", () => {
        expect(championSplashPath('Ahri')).toBe('/img/splash/Ahri_0.webp')
        expect(championSplashPath('Fiddlesticks')).toBe('/img/splash/Fiddlesticks_0.webp')
    })

    test('has no path for a champion the site does not know yet', () => {
        expect(championSplashPath('Newchamp')).toBeNull()
        expect(championSplashPath('../Ahri')).toBeNull()
    })
})

describe('imageUpstream', () => {
    test("maps a wiki path to Fandom's resized WebP for that width", () => {
        expect(imageUpstream('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w256.webp')).toEqual({
            source: 'fandom',
            url: `${FAKER}/revision/latest/scale-to-width-down/256`,
            pinned: false,
        })
    })

    test('passes the cache-buster on and marks the image as pinned to its revision', () => {
        expect(imageUpstream('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w640.webp?cb=20221015004607&utm=x')).toEqual({
            source: 'fandom',
            url: `${FAKER}/revision/latest/scale-to-width-down/640?cb=20221015004607`,
            pinned: true,
        })
    })

    test('reverses every path the builder makes', () => {
        const path = fandomImagePath(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png/revision/latest?cb=7`, 96)
        expect(path).not.toBeNull()
        expect(imageUpstream(path ?? '')?.url).toBe(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png/revision/latest/scale-to-width-down/96?cb=7`)
    })

    test("maps a splash path to Data Dragon's splash, under the file name Data Dragon uses", () => {
        expect(imageUpstream('/img/splash/Ahri_0.webp')).toEqual({
            source: 'splash',
            url: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg',
            pinned: false,
        })
        expect(imageUpstream('/img/splash/Fiddlesticks_12.webp')?.url).toBe(
            'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/FiddleSticks_12.jpg',
        )
    })

    test.each([
        ['a width it does not serve', '/img/fandom/5/5a/A.png/w100.webp'],
        ['another suffix', '/img/fandom/5/5a/A.png/w256.png'],
        ['an upper-case hash directory', '/img/fandom/5/5A/A.png/w256.webp'],
        ['a hash directory of the wrong length', '/img/fandom/55/5a/A.png/w256.webp'],
        ['an encoded slash', '/img/fandom/5/5a/..%2F..%2Fx.png/w256.webp'],
        ['a lower-case encoded slash', '/img/fandom/5/5a/a%2fb.png/w256.webp'],
        ['a parent directory', '/img/fandom/5/5a/../w256.webp'],
        ['dots in the file name', '/img/fandom/5/5a/a..png/w256.webp'],
        ['a broken percent escape', '/img/fandom/5/5a/a%E0%A4%A.png/w256.webp'],
        ['a file name that is too long', `/img/fandom/5/5a/${'a'.repeat(200)}.png/w256.webp`],
        ['a cache-buster that is not digits', '/img/fandom/5/5a/A.png/w256.webp?cb=1;x'],
        ['an extra path segment', '/img/fandom/5/5a/x/A.png/w256.webp'],
        ['a champion it does not know', '/img/splash/Newchamp_0.webp'],
        ['a skin number out of range', '/img/splash/Ahri_100.webp'],
        ['a skin number with a leading zero', '/img/splash/Ahri_01.webp'],
        ['an unknown source', '/img/other/Ahri_0.webp'],
        ['a path outside /img', '/fandom/5/5a/A.png/w256.webp'],
        ['a protocol-relative path', '//evil.example/img/splash/Ahri_0.webp'],
        ['a full URL', 'https://evil.example/img/splash/Ahri_0.webp'],
    ])('rejects %s', (_case, path) => {
        expect(imageUpstream(path)).toBeNull()
    })
})

describe('IMAGE_UPSTREAM_ORIGINS', () => {
    test('names the one host each /img/{source}/ path is fetched from', () => {
        const upstreams = [imageUpstream('/img/fandom/5/5a/A.png/w64.webp'), imageUpstream('/img/splash/Ahri_0.webp')]

        for (const upstream of upstreams) {
            expect(upstream).not.toBeNull()
            if (upstream) expect(new URL(upstream.url).origin).toBe(IMAGE_UPSTREAM_ORIGINS[upstream.source])
        }
    })
})
