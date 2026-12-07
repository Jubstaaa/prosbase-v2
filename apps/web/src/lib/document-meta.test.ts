import type { RouteMeta } from '@prosbase/shared/api'

import { describe, expect, test } from 'bun:test'

import {
    heroImage,
    jsonLdPayload,
    metaResponse,
    unavailableMeta,
} from './document-meta.ts'

const META: RouteMeta = {
    canonical: 'https://prosbase.com/player/faker',
    description: 'Pro player',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
    title: 'Faker',
}

describe('heroImage', () => {
    test('uses the player photo exactly as the hero image requests it', () => {
        const photo =
            'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker.png'

        expect(heroImage({ championId: 'Ahri', playerPhoto: photo })).toEqual({
            className: 'pb-shell-photo',
            height: 260,
            url: `${photo}/revision/latest/scale-to-width-down/640`,
            width: 352,
        })
    })

    test('uses the champion splash exactly as the champion page requests it', () => {
        expect(heroImage({ championId: 'Ahri' })).toEqual({
            className: 'pb-shell-splash',
            height: 400,
            url: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg',
            width: 1280,
        })
    })

    test('has no hero image on pages without one', () => {
        expect(heroImage({})).toBeNull()
    })
})

describe('jsonLdPayload', () => {
    test('adds the schema.org context', () => {
        expect(JSON.parse(jsonLdPayload({ '@type': 'Person' }))).toEqual({
            '@context': 'https://schema.org',
            '@type': 'Person',
        })
    })

    test('escapes JSON-LD so it cannot close its script tag or break a line', () => {
        const payload = jsonLdPayload({
            '@type': 'Person',
            'name': '</script><b>\u2028\u2029',
        })

        expect(payload).toContain(
            '"name":"\\u003c/script>\\u003cb>\\u2028\\u2029"'
        )
        expect(JSON.parse(payload).name).toBe('</script><b>\u2028\u2029')
    })
})

describe('unavailableMeta', () => {
    test('keeps the page out of the index under its own canonical URL', () => {
        const meta = unavailableMeta('https://prosbase.com', '/player/faker')

        expect(meta.noindex).toBe(true)
        expect(meta.canonical).toBe('https://prosbase.com/player/faker')
    })
})

describe('metaResponse', () => {
    test('answers 503 without caching when meta is unavailable', () => {
        expect(metaResponse(undefined)).toEqual({
            headers: { 'Cache-Control': 'no-store', 'Retry-After': '120' },
            status: 503,
        })
    })

    test('redirects only when a target is present', () => {
        expect(
            metaResponse({ ...META, redirect: '/player/faker', status: 301 })
        ).toEqual({
            headers: {},
            redirect: '/player/faker',
            status: 301,
        })
        expect(metaResponse({ ...META, status: 301 }).status).toBe(200)
    })

    test('keeps 404 and 410 with a short edge cache', () => {
        expect(metaResponse({ ...META, status: 404 })).toEqual({
            headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' },
            status: 404,
        })
        expect(metaResponse({ ...META, status: 410 }).status).toBe(410)
    })

    test('caches regular pages at the edge', () => {
        const response = metaResponse(META)

        expect(response.status).toBe(200)
        expect(response.headers['Cache-Control']).toBe(
            'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
        )
        expect(response.headers['CDN-Cache-Control']).toBe(
            'public, s-maxage=300, stale-while-revalidate=60'
        )
    })
})
