import type { RouteMeta } from '@prosbase/shared/api'

import { describe, expect, mock, test } from 'bun:test'

import type { Route } from './+types/root'

const META: RouteMeta = {
    canonical: 'https://prosbase.com/player/faker',
    description: 'Pro player',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
    title: 'Faker',
}

let answer: RouteMeta | undefined = META
const lookups: string[] = []

void mock.module('./lib/meta.server.ts', () => ({
    lookupMeta: (path: string) => {
        lookups.push(path)
        return Promise.resolve(answer)
    },
    siteUrl: 'https://prosbase.com',
}))

void mock.module('./lib/lol/ddragon-version.server.ts', () => ({
    latestDdragonVersion: () => Promise.resolve('16.1.1'),
}))

const { loader, shouldRevalidate } = await import('./root.tsx')

function load(url: string) {
    return loader({
        context: undefined,
        params: {},
        request: new Request(url),
        unstable_pattern: '',
        url: new URL(url.replace(/\.data(?=$|\?)/, '')),
    } as unknown as Route.LoaderArgs)
}

async function moved(url: string) {
    const result = await load(url)
    if (!(result instanceof Response))
        throw new TypeError('expected a redirect')
    return result
}

async function page(url: string) {
    const result = await load(url)
    if (result instanceof Response) throw new TypeError('unexpected redirect')
    return result
}

describe('root loader', () => {
    test('looks up the page path, not the data request path', async () => {
        answer = META

        await page('https://prosbase.com/pros.data?role=mid')

        expect(lookups.at(-1)).toBe('/pros')
    })

    test('never runs again after the document, as RouteMeta fetches meta on client navigations', () => {
        expect(shouldRevalidate()).toBe(false)
    })

    test('passes the route meta and the Data Dragon version to the page with edge cache headers', async () => {
        answer = META

        const result = await page('https://prosbase.com/player/faker')

        expect(result.init?.status).toBe(200)
        expect(result.data).toEqual({
            available: true,
            ddragonVersion: '16.1.1',
            meta: META,
        })
        expect(new Headers(result.init?.headers).get('Cache-Control')).toBe(
            'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
        )
    })

    test('keeps a missing page a 404', async () => {
        answer = { ...META, status: 404 }

        expect(
            (await page('https://prosbase.com/player/nobody')).init?.status
        ).toBe(404)
    })

    test('redirects a moved page permanently, keeping the query', async () => {
        answer = { ...META, redirect: '/player/faker', status: 301 }

        const response = await moved(
            'https://prosbase.com/player/hide-on-bush?tab=stats'
        )

        expect(response.status).toBe(301)
        expect(response.headers.get('Location')).toBe('/player/faker?tab=stats')
    })

    test('answers 503, uncached and out of the index, while the API is away', async () => {
        answer = undefined

        const result = await page('https://prosbase.com/player/faker')

        expect(result.init?.status).toBe(503)
        expect(new Headers(result.init?.headers).get('Cache-Control')).toBe(
            'no-store'
        )
        expect(result.data.available).toBe(false)
        expect(result.data.meta.noindex).toBe(true)
        expect(result.data.meta.canonical).toBe(
            'https://prosbase.com/player/faker'
        )
    })
})
