import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

import { mockApi, renderRoute, unavailable, type ApiRequest } from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'
import { StreamsPage } from './streams.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

const stream = (username: string, rosterName: string, viewerCount: number) => ({
    username,
    viewerCount,
    player: { slug: rosterName.toLowerCase(), rosterName, role: 'mid', photo: null, nationalities: [{ code: 'KR' }] },
})

function renderStreams() {
    return renderRoute(
        <InViewport>
            <StreamsPage />
        </InViewport>,
        { path: '/streams' },
    )
}

function streamRequests() {
    return api.requests.filter((request) => request.path.endsWith('/streams')).map((request) => Object.fromEntries(request.query))
}

describe('StreamsPage', () => {
    test('a search in the address is applied', async () => {
        api = mockApi({ '/streams': { data: [stream('faker', 'Faker', 5)], meta: { page: 1, hasNextPage: false } } })

        renderRoute(
            <InViewport>
                <StreamsPage />
            </InViewport>,
            { path: '/streams', url: '/streams?search=fa' },
        )

        await screen.findByRole('link', { name: /Faker/ })
        expect(streamRequests()).toEqual([{ page: '1', limit: '9', search: 'fa' }])
    })

    test("shows each stream's player and viewers, and plays it only when asked", async () => {
        api = mockApi({
            '/streams': { data: [stream('faker', 'Faker', 1200), stream('caps', 'Caps', 0)], meta: { page: 1, hasNextPage: false } },
        })
        renderStreams()

        const faker = await screen.findByRole('link', { name: /Faker/ })
        expect(faker.getAttribute('href')).toBe('/player/faker')
        expect(faker.textContent).toContain('1200')
        expect(screen.getByRole('link', { name: /Caps/ }).textContent).not.toContain('0')
        expect(document.querySelector('iframe')).toBeNull()

        fireEvent.click(screen.getAllByRole('button', { name: 'Stream Preview' })[0] as HTMLElement)

        expect(document.querySelector('iframe')?.getAttribute('src')).toBe('https://player.twitch.tv/?channel=faker&parent=prosbase.test')
    })

    test('a failed next page keeps the loaded streams and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/streams': (request: ApiRequest) => {
                if (request.query.get('page') !== '2') return { data: [stream('faker', 'Faker', 5)], meta: { page: 1, hasNextPage: true } }
                return failNext ? unavailable() : { data: [stream('caps', 'Caps', 5)], meta: { page: 2, hasNextPage: false } }
            },
        })
        renderStreams()

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))
        expect((await screen.findByRole('alert')).textContent).toContain('Could not load more')
        expect(screen.getByRole('link', { name: /Faker/ })).toBeTruthy()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByRole('link', { name: /Caps/ })).toBeTruthy()
    })

    test('search is sent once typing pauses, and more streams load on request', async () => {
        api = mockApi({
            '/streams': (request: ApiRequest) =>
                request.query.get('page') === '2'
                    ? { data: [stream('caps', 'Caps', 5)], meta: { page: 2, hasNextPage: false } }
                    : { data: [stream('faker', 'Faker', 5)], meta: { page: 1, hasNextPage: true } },
        })
        renderStreams()

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search streams' }), { target: { value: 'fa' } })
        await waitFor(() => expect(streamRequests()).toHaveLength(2), { timeout: 2000 })
        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))

        expect(await screen.findByRole('link', { name: /Caps/ })).toBeTruthy()
        expect(streamRequests()).toEqual([
            { page: '1', limit: '9' },
            { page: '1', limit: '9', search: 'fa' },
            { page: '2', limit: '9', search: 'fa' },
        ])
    })

    test('says when nobody is live, and reports a failed load as an error', async () => {
        api = mockApi({ '/streams': { data: [], meta: { page: 1, hasNextPage: false } } })
        renderStreams()
        expect(await screen.findByText('No streams currently online')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({}, { offline: true })
        renderStreams()
        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })
})
