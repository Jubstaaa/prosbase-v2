import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

import { mockApi, renderRoute, type ApiRequest, unavailable } from '@/test/render.tsx'
import { PentakillsPage } from './pentakills.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

const video = (id: number, playerSlug: string, playerRosterName: string) => ({
    id,
    url: `https://www.youtube.com/watch?v=video${id}&t=42`,
    championId: 103,
    playerSlug,
    playerPhoto: null,
    playerRosterName,
})

function videoRequests() {
    return api.requests.filter((request) => request.path.endsWith('/pentakills/videos')).map((request) => Object.fromEntries(request.query))
}

describe('PentakillsPage', () => {
    test('lists videos with the player who scored them, and filters by a player picked from the search', async () => {
        api = mockApi({
            '/champion.json': unavailable(),
            '/pentakills/videos': (request: ApiRequest) =>
                request.query.get('player') === 'faker'
                    ? { data: [video(2, 'faker', 'Faker')], meta: { page: 1, hasNextPage: false } }
                    : { data: [video(1, 'caps', 'Caps')], meta: { page: 1, hasNextPage: false } },
            '/players': { data: [{ slug: 'faker', rosterName: 'Faker', photo: null, team: { name: 'T1' } }], meta: { nextCursor: null } },
        })
        renderRoute(<PentakillsPage />, { path: '/pentakills' })

        const caps = await screen.findByRole('link', { name: 'Caps' })
        expect(caps.getAttribute('href')).toBe('/player/caps')
        expect(screen.getByRole('link', { name: 'YouTube' }).getAttribute('href')).toBe('https://www.youtube.com/watch?v=video1&t=42')

        fireEvent.click(screen.getByRole('button', { name: /Filter by player/ }))
        fireEvent.click(await screen.findByRole('option', { name: /Faker/ }, { timeout: 2000 }))

        expect(await screen.findByRole('link', { name: 'Faker' })).toBeTruthy()
        expect(videoRequests()).toEqual([
            { page: '1', limit: '20' },
            { player: 'faker', page: '1', limit: '20' },
        ])
    })

    test('loads the next page on request', async () => {
        api = mockApi({
            '/champion.json': unavailable(),
            '/pentakills/videos': (request: ApiRequest) =>
                request.query.get('page') === '2'
                    ? { data: [video(2, 'faker', 'Faker')], meta: { page: 2, hasNextPage: false } }
                    : { data: [video(1, 'caps', 'Caps')], meta: { page: 1, hasNextPage: true } },
        })
        renderRoute(<PentakillsPage />, { path: '/pentakills' })

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))

        expect(await screen.findByRole('link', { name: 'Faker' })).toBeTruthy()
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Load More' })).toBeNull())
    })

    test('a failed next page keeps the loaded videos and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/champion.json': unavailable(),
            '/pentakills/videos': (request: ApiRequest) => {
                if (request.query.get('page') !== '2') return { data: [video(1, 'caps', 'Caps')], meta: { page: 1, hasNextPage: true } }
                return failNext ? unavailable() : { data: [video(2, 'faker', 'Faker')], meta: { page: 2, hasNextPage: false } }
            },
        })
        renderRoute(<PentakillsPage />, { path: '/pentakills' })

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))
        expect((await screen.findByRole('alert')).textContent).toContain('Could not load more')
        expect(screen.getByRole('link', { name: 'Caps' })).toBeTruthy()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByRole('link', { name: 'Faker' })).toBeTruthy()
    })

    test('Try Again after a failed first load asks the API again', async () => {
        let fail = true
        api = mockApi({
            '/champion.json': unavailable(),
            '/pentakills/videos': () =>
                fail ? unavailable() : { data: [video(1, 'caps', 'Caps')], meta: { page: 1, hasNextPage: false } },
        })
        renderRoute(<PentakillsPage />, { path: '/pentakills' })

        await screen.findByRole('alert')
        fail = false
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

        expect(await screen.findByRole('link', { name: 'Caps' })).toBeTruthy()
    })

    test('says when there are no videos, and reports a failed load as an error', async () => {
        api = mockApi({ '/champion.json': unavailable(), '/pentakills/videos': { data: [], meta: { page: 1, hasNextPage: false } } })
        renderRoute(<PentakillsPage />, { path: '/pentakills' })
        expect(await screen.findByText('No pentakill videos found.')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({ '/champion.json': unavailable() }, { offline: true })
        renderRoute(<PentakillsPage />, { path: '/pentakills' })
        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })
})
