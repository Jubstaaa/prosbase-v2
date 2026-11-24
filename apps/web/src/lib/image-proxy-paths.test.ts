import { describe, expect, test } from 'bun:test'

import championIds from './champion-icon-ids.json'

import {
    championSplashUrl,
    fandomImageUrl,
    HERO_IMAGE_WIDTH,
    IMAGE_UPSTREAM_ORIGINS,
    imageUpstream,
    imageUpstreamPath,
    revisionTime,
} from './image-proxy-paths.ts'

const WIKI = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'
const FAKER = `${WIKI}/5/5a/T1_Faker_2026_LCK_Cup.png`
const FAKER_PROXIED = '/img/fandom/5/5a/T1_Faker_2026_LCK_Cup.png'
const REVISION = '20221015004607'
const NOW = Date.UTC(2026, 10, 23, 12, 0, 0)

function upstream(pathAndQuery: string, now = NOW) {
    const queryStart = pathAndQuery.indexOf('?')
    return queryStart === -1
        ? imageUpstream(pathAndQuery, '', now)
        : imageUpstream(pathAndQuery.slice(0, queryStart), pathAndQuery.slice(queryStart), now)
}

describe('fandomImageUrl', () => {
    test('serves a wiki upload from the site under its own path, ending in .webp so the edge caches it', () => {
        expect(fandomImageUrl(FAKER, 256)).toBe(`${FAKER_PROXIED}/w256.webp`)
    })

    test('keeps the revision cache-buster, and only that, from a revisioned upload', () => {
        expect(fandomImageUrl(`${FAKER}/revision/latest?cb=${REVISION}&format=original`, 640)).toBe(
            `${FAKER_PROXIED}/w640.webp?cb=${REVISION}`,
        )
    })

    test.each(['x1', '1', '2022101500460', '202210150046071', ''])('drops a cache-buster %p that is not a MediaWiki timestamp', (cb) => {
        expect(fandomImageUrl(`${FAKER}/revision/latest?cb=${cb}`, 96)).toBe(`${FAKER_PROXIED}/w96.webp`)
    })

    // A cb the decoder refuses would turn the image into the proxy's cached 404 instead of the image.
    test.each(['20221315004607', '20220230004607', '20041231235959', '29991231000000'])(
        'drops a cache-buster %p that names no plausible upload time',
        (cb) => {
            expect(fandomImageUrl(`${FAKER}/revision/latest?cb=${cb}`, 96)).toBe(`${FAKER_PROXIED}/w96.webp`)
        },
    )

    test.each([REVISION, '20221315004607', '20041231235959', '29991231000000', 'x1', ''])(
        'every /img URL it builds for cb=%p is one the decoder accepts',
        (cb) => {
            const path = fandomImageUrl(`${FAKER}/revision/latest?cb=${cb}`, 96)
            expect(path.startsWith('/img/')).toBe(true)
            expect(upstream(path, Date.now())).not.toBeNull()
        },
    )

    test('rescales an image stored already scaled to the width asked for', () => {
        expect(fandomImageUrl(`${FAKER}/revision/latest/scale-to-width-down/40?cb=${REVISION}`, 96)).toBe(
            `${FAKER_PROXIED}/w96.webp?cb=${REVISION}`,
        )
    })

    // Rounding up keeps an image sharp at the size asked for; a width that is not a number at all
    // gets the largest, as blurring a hero image is worse than a few extra KiB on a thumbnail.
    test.each([
        [0, 96],
        [-5, 96],
        [1, 96],
        [64, 96],
        [96, 96],
        [97, 256],
        [256, 256],
        [257, 640],
        [640, 640],
        [641, 640],
        [Infinity, 640],
        [NaN, 640],
    ])('serves a width of %p at %p px', (asked, served) => {
        expect(fandomImageUrl(FAKER, asked)).toEndWith(`/w${served}.webp`)
    })

    test('keeps a percent-encoded file name as it is', () => {
        expect(fandomImageUrl(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png`, 256)).toBe(
            "/img/fandom/a/b3/Caf%C3%A9_(LoL)_Player's.png/w256.webp",
        )
    })

    test('accepts the host in any case and with the default port spelled out', () => {
        const url = 'https://Static.Wikia.NOCOOKIE.net:443/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png'
        expect(fandomImageUrl(url, 256)).toBe(`${FAKER_PROXIED}/w256.webp`)
    })

    // Fandom still resizes what the site cannot proxy, rather than send a 500 KB original.
    test.each([
        ['a character outside the file name set', `${WIKI}/2/26/A&B.png`, `${WIKI}/2/26/A&B.png/revision/latest/scale-to-width-down/96`],
        [
            'a revisioned odd name, keeping its query',
            `${WIKI}/2/26/A&B.png/revision/latest?cb=1`,
            `${WIKI}/2/26/A&B.png/revision/latest/scale-to-width-down/96?cb=1`,
        ],
        [
            'an odd name stored already scaled, rescaled to the width asked for',
            `${WIKI}/2/26/A&B.png/revision/latest/scale-to-width-down/40`,
            `${WIKI}/2/26/A&B.png/revision/latest/scale-to-width-down/96`,
        ],
        [
            'another wiki on the same host',
            'https://static.wikia.nocookie.net/other_wiki/images/5/5a/A.png',
            'https://static.wikia.nocookie.net/other_wiki/images/5/5a/A.png/revision/latest/scale-to-width-down/96',
        ],
        ['an encoded slash in the file name', `${WIKI}/5/5a/a%2Fb.png`, `${WIKI}/5/5a/a%2Fb.png/revision/latest/scale-to-width-down/96`],
        [
            'user info, which is dropped',
            'https://user:secret@static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/A.png',
            `${WIKI}/5/5a/A.png/revision/latest/scale-to-width-down/96`,
        ],
    ])("falls back to Fandom's own thumbnail for %s", (_case, url, expected) => {
        expect(fandomImageUrl(url, 80)).toBe(expected)
    })

    test.each([
        ['another host', 'https://prosbasev2.fra1.digitaloceanspaces.com/players/faker.webp'],
        ['not a URL at all', 'not a url'],
        ['a lookalike host', 'https://static.wikia.nocookie.net.evil.example/lolesports_gamepedia_en/images/5/5a/A.png'],
    ])('leaves %s as it is', (_case, url) => {
        expect(fandomImageUrl(url, 256)).toBe(url)
    })
})

describe('championSplashUrl', () => {
    // The list is regenerated by a script; an id the decoder refuses would be a cached 404 splash.
    test('every champion the site lists has a splash path the decoder accepts', () => {
        for (const id of championIds) expect(upstream(championSplashUrl(id))).not.toBeNull()
    })

    test("serves a known champion's base splash from the site", () => {
        expect(championSplashUrl('Ahri')).toBe('/img/splash/Ahri_0.webp')
        expect(championSplashUrl('Fiddlesticks')).toBe('/img/splash/Fiddlesticks_0.webp')
    })

    test("falls back to Data Dragon's unversioned splash for a champion the site does not list yet", () => {
        expect(championSplashUrl('Newchamp')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Newchamp_0.jpg')
    })
})

describe('revisionTime', () => {
    test('reads a MediaWiki timestamp as UTC', () => {
        expect(revisionTime(REVISION)).toBe(Date.UTC(2022, 9, 15, 0, 46, 7))
    })

    test.each(['20221315004607', '20220230004607', '20221015244607', '20221015006007', '20221015004660', 'abcdefghijklmn', '2022'])(
        'is NaN for %p, which is not a real moment',
        (revision) => {
            expect(revisionTime(revision)).toBeNaN()
        },
    )
})

describe('imageUpstream', () => {
    test("maps a wiki path to Fandom's resized WebP for that width, in the thumbnail lane", () => {
        expect(upstream(`${FAKER_PROXIED}/w256.webp`)).toEqual({
            source: 'fandom',
            url: `${FAKER}/revision/latest/scale-to-width-down/256`,
            cacheKey: `${FAKER}/revision/latest/scale-to-width-down/256`,
            width: 256,
            lane: 'thumbnail',
            revision: undefined,
        })
    })

    // The revision goes upstream, so Fandom's CDN answers with the upload it names; the cache key
    // leaves it out, so a stream of made-up revisions cannot mint new memory cache entries.
    test('sends the revision upstream but keys the image without it', () => {
        expect(upstream(`${FAKER_PROXIED}/w96.webp?cb=${REVISION}`)).toEqual({
            source: 'fandom',
            url: `${FAKER}/revision/latest/scale-to-width-down/96?cb=${REVISION}`,
            cacheKey: `${FAKER}/revision/latest/scale-to-width-down/96`,
            width: 96,
            lane: 'thumbnail',
            revision: REVISION,
        })
    })

    test('puts the hero photo and the splash in the hero lane', () => {
        expect(upstream(`${FAKER_PROXIED}/w${HERO_IMAGE_WIDTH}.webp`)?.lane).toBe('hero')
        expect(upstream('/img/splash/Ahri_0.webp')).toEqual({
            source: 'splash',
            url: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg',
            cacheKey: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg',
            lane: 'hero',
        })
    })

    test('reverses every path the builder makes', () => {
        const path = fandomImageUrl(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png/revision/latest?cb=${REVISION}`, 96)
        expect(upstream(path)?.url).toBe(`${WIKI}/a/b3/Caf%C3%A9_(LoL)_Player's.png/revision/latest/scale-to-width-down/96?cb=${REVISION}`)
    })

    test("uses Data Dragon's own file name for a splash", () => {
        expect(upstream('/img/splash/Fiddlesticks_0.webp')?.url).toBe(
            'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/FiddleSticks_0.jpg',
        )
    })

    test.each([
        ['a width it no longer serves', `${FAKER_PROXIED}/w64.webp`],
        ['a width it never served', `${FAKER_PROXIED}/w100.webp`],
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
    ])('rejects %s', (_case, path) => {
        expect(upstream(path)).toBeNull()
    })

    // Only the query the builders emit, so no other query can mint a new edge cache entry.
    test.each([
        ['a cache-buster that is not digits', '?cb=1;x'],
        ['a short cache-buster', '?cb=1'],
        ['an empty cache-buster', '?cb='],
        ['a repeated cache-buster', `?cb=${REVISION}&cb=${REVISION}`],
        ['two different cache-busters', `?cb=${REVISION}&cb=20221015004608`],
        ['another parameter', '?foo=1'],
        ['another parameter after the cache-buster', `?cb=${REVISION}&utm=x`],
        ['another parameter before the cache-buster', `?utm=x&cb=${REVISION}`],
        ['an encoded cache-buster name', `?%63b=${REVISION}`],
        ['a month that does not exist', '?cb=20221315004607'],
        ['the 30th of February', '?cb=20220230004607'],
        ['a revision before Leaguepedia moved to Fandom', '?cb=20041231235959'],
        ['a revision more than a day ahead', '?cb=20261124120001'],
    ])('rejects a wiki path with %s', (_case, query) => {
        expect(upstream(`/img/fandom/5/5a/A.png/w256.webp${query}`)).toBeNull()
    })

    test.each([
        ['the earliest revision accepted', '?cb=20050101000000'],
        ['a revision up to a day ahead, for clock skew', '?cb=20261124120000'],
    ])('accepts %s', (_case, query) => {
        expect(upstream(`/img/fandom/5/5a/A.png/w256.webp${query}`)).not.toBeNull()
    })

    test.each(['?cb=20221015004607', '?foo=1'])('rejects a splash path with the query %p', (query) => {
        expect(upstream(`/img/splash/Ahri_0.webp${query}`)).toBeNull()
    })
})

describe('imageUpstreamPath', () => {
    test('is the path and query the Vite dev proxy asks the upstream for', () => {
        expect(imageUpstreamPath(`${FAKER_PROXIED}/w640.webp?cb=${REVISION}`)).toBe(
            `/lolesports_gamepedia_en/images/5/5a/T1_Faker_2026_LCK_Cup.png/revision/latest/scale-to-width-down/640?cb=${REVISION}`,
        )
        expect(imageUpstreamPath('/img/splash/Ahri_0.webp')).toBe('/cdn/img/champion/splash/Ahri_0.jpg')
    })

    test('is null for a path the proxy does not serve', () => {
        expect(imageUpstreamPath('/img/fandom/5/5a/..%2Fx.png/w640.webp')).toBeNull()
        expect(imageUpstreamPath('/img/fandom/5/5a/A.png/w256.webp?foo=1')).toBeNull()
    })
})

describe('IMAGE_UPSTREAM_ORIGINS', () => {
    test('names the one host each /img/{source}/ path is fetched from', () => {
        const upstreams = [upstream('/img/fandom/5/5a/A.png/w96.webp'), upstream('/img/splash/Ahri_0.webp')]

        for (const image of upstreams) {
            expect(image).not.toBeNull()
            if (image) expect(new URL(image.url).origin).toBe(IMAGE_UPSTREAM_ORIGINS[image.source])
        }
    })
})
