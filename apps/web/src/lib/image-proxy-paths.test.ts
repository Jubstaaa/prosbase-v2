import { describe, expect, test } from 'bun:test'

import {
    championSplashPath,
    fandomImagePath,
    HERO_IMAGE_WIDTH,
    IMAGE_UPSTREAM_ORIGINS,
    imageUpstream,
    imageUpstreamPath,
} from './image-proxy-paths.ts'

const WIKI = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'
const FAKER = `${WIKI}/5/5a/T1_Faker_2026_LCK_Cup.png`
const REVISION = '20221015004607'

describe('fandomImagePath', () => {
    test('serves a wiki upload from the site under its own path, ending in .webp so the edge caches it', () => {
        expect(fandomImagePath(FAKER, 256)).toBe('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w256.webp')
    })

    test('keeps the revision cache-buster, and only that, from a pinned upload', () => {
        expect(fandomImagePath(`${FAKER}/revision/latest?cb=${REVISION}&format=original`, 640)).toBe(
            `/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w640.webp?cb=${REVISION}`,
        )
    })

    test.each(['x1', '1', '2022101500460', '202210150046071', ''])('drops a cache-buster %p that is not a MediaWiki timestamp', (cb) => {
        expect(fandomImagePath(`${FAKER}/revision/latest?cb=${cb}`, 64)).toBe('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w64.webp')
    })

    test('rescales an image stored already scaled to the width asked for', () => {
        expect(fandomImagePath(`${FAKER}/revision/latest/scale-to-width-down/40?cb=${REVISION}`, 96)).toBe(
            `/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w96.webp?cb=${REVISION}`,
        )
    })

    // Rounding up keeps an image sharp at the size asked for; a width that is not a number at all
    // gets the largest, as blurring a hero image is worse than a few extra KiB on a thumbnail.
    test.each([
        [0, 64],
        [-5, 64],
        [1, 64],
        [64, 64],
        [65, 96],
        [96, 96],
        [97, 256],
        [256, 256],
        [257, 640],
        [640, 640],
        [641, 640],
        [Infinity, 640],
        [NaN, 640],
    ])('serves a width of %p at %p px', (asked, served) => {
        expect(fandomImagePath(FAKER, asked)).toEndWith(`/w${served}.webp`)
    })

    test('keeps a percent-encoded file name as it is', () => {
        expect(fandomImagePath(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png`, 256)).toBe(
            "/img/fandom/a/b3/Caf%C3%A9_(LoL)_Player's.png/w256.webp",
        )
    })

    test('accepts the host in any case and with the default port spelled out', () => {
        const url = 'https://Static.Wikia.NOCOOKIE.net:443/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png'
        expect(fandomImagePath(url, 256)).toBe('/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w256.webp')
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
        ['another port', 'https://static.wikia.nocookie.net:8443/lolesports_gamepedia_en/images/5/5a/A.png'],
        ['user info', 'https://user:secret@static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/A.png'],
        ['a user name alone', 'https://user@static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/A.png'],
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
            width: 256,
            pinned: false,
        })
    })

    // Fandom's revision/latest answers the same bytes with or without cb; it only has to differ in
    // the public URL, where it gives the browser and the edge a new object for a new revision.
    test('marks a path with a revision as pinned, without sending the revision upstream', () => {
        expect(imageUpstream(`/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w640.webp?cb=${REVISION}`)).toEqual({
            source: 'fandom',
            url: `${FAKER}/revision/latest/scale-to-width-down/640`,
            width: 640,
            pinned: true,
        })
    })

    test('reverses every path the builder makes', () => {
        const path = fandomImagePath(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png/revision/latest?cb=${REVISION}`, 96)
        expect(path).not.toBeNull()
        expect(imageUpstream(path ?? '')?.url).toBe(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png/revision/latest/scale-to-width-down/96`)
    })

    test("maps a splash path to Data Dragon's base splash, under the file name Data Dragon uses", () => {
        expect(imageUpstream('/img/splash/Ahri_0.webp')).toEqual({
            source: 'splash',
            url: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg',
            pinned: false,
        })
        expect(imageUpstream('/img/splash/Fiddlesticks_0.webp')?.url).toBe(
            'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/FiddleSticks_0.jpg',
        )
    })

    test('names the hero width', () => {
        expect(HERO_IMAGE_WIDTH).toBe(640)
    })

    test.each([
        ['a width it does not serve', '/img/fandom/5/5a/A.png/w100.webp'],
        ['another suffix', '/img/fandom/5/5a/A.png/w256.png'],
        ['an upper-case hash directory', '/img/fandom/5/5A/A.png/w256.webp'],
        ['a hash directory of the wrong length', '/img/fandom/55/5a/A.png/w256.webp'],
        ['an encoded slash', '/img/fandom/5/5a/..%2F..%2Fx.png/w256.webp'],
        ['a lower-case encoded slash', '/img/fandom/5/5a/a%2fb.png/w256.webp'],
        ['a double-encoded slash', '/img/fandom/5/5a/a%252Fb.png/w256.webp'],
        ['an encoded percent sign', '/img/fandom/5/5a/100%25.png/w256.webp'],
        ['an encoded backslash', '/img/fandom/5/5a/a%5Cb.png/w256.webp'],
        ['an encoded NUL', '/img/fandom/5/5a/a%00.png/w256.webp'],
        ['an encoded control character', '/img/fandom/5/5a/a%0A.png/w256.webp'],
        ['encoded dots', '/img/fandom/5/5a/%2e%2e.png/w256.webp'],
        ['a parent directory', '/img/fandom/5/5a/../w256.webp'],
        ['dots in the file name', '/img/fandom/5/5a/a..png/w256.webp'],
        ['a broken percent escape', '/img/fandom/5/5a/a%E0%A4%A.png/w256.webp'],
        ['a file name that is too long', `/img/fandom/5/5a/${'a'.repeat(200)}.png/w256.webp`],
        ['an extra path segment', '/img/fandom/5/5a/x/A.png/w256.webp'],
        ['a champion it does not know', '/img/splash/Newchamp_0.webp'],
        ['a skin other than the base one', '/img/splash/Ahri_1.webp'],
        ['a skin number with a leading zero', '/img/splash/Ahri_00.webp'],
        ['an unknown source', '/img/other/Ahri_0.webp'],
        ['a path outside /img', '/fandom/5/5a/A.png/w256.webp'],
        ['a protocol-relative path', '//evil.example/img/splash/Ahri_0.webp'],
        ['a full URL', 'https://evil.example/img/splash/Ahri_0.webp'],
    ])('rejects %s', (_case, path) => {
        expect(imageUpstream(path)).toBeNull()
    })

    // Only the query the builders emit, so no other query can mint a new edge cache entry.
    test.each([
        ['a cache-buster that is not digits', `?cb=1;x`],
        ['a short cache-buster', '?cb=1'],
        ['an empty cache-buster', '?cb='],
        ['a repeated cache-buster', `?cb=${REVISION}&cb=${REVISION}`],
        ['two different cache-busters', `?cb=${REVISION}&cb=20221015004608`],
        ['another parameter', '?foo=1'],
        ['another parameter after the cache-buster', `?cb=${REVISION}&utm=x`],
        ['another parameter before the cache-buster', `?utm=x&cb=${REVISION}`],
        ['an encoded cache-buster name', `?%63b=${REVISION}`],
    ])('rejects a wiki path with %s', (_case, query) => {
        expect(imageUpstream(`/img/fandom/5/5a/A.png/w256.webp${query}`)).toBeNull()
    })

    test.each(['?cb=20221015004607', '?foo=1', '?'])('rejects a splash path with the query %p', (query) => {
        expect(imageUpstream(`/img/splash/Ahri_0.webp${query}`)).toBeNull()
    })
})

describe('imageUpstreamPath', () => {
    test('is the path and query the Vite dev proxy asks the upstream for', () => {
        expect(imageUpstreamPath(`/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png/w640.webp?cb=${REVISION}`)).toBe(
            '/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png/revision/latest/scale-to-width-down/640',
        )
        expect(imageUpstreamPath('/img/splash/Ahri_0.webp')).toBe('/cdn/img/champion/splash/Ahri_0.jpg')
    })

    test('is null for a path the proxy does not serve', () => {
        expect(imageUpstreamPath('/img/fandom/5/5a/..%2Fx.png/w640.webp')).toBeNull()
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
