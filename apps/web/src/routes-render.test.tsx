import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { afterAll, afterEach, describe, expect, test } from 'bun:test'
import { useState } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { getQueryClient } from '@/lib/query-client.ts'
import { mockApi, renderComponent } from '@/test/render.tsx'
import { routeObjects } from '@/test/route-tree.ts'

function App() {
    const [router] = useState(() => createBrowserRouter(routeObjects()))
    return <RouterProvider router={router} />
}

let api = mockApi({}, { offline: true })
api.restore()

const queryClient = getQueryClient()
queryClient.setDefaultOptions({ queries: { retry: false } })

afterEach(async () => {
    await queryClient.cancelQueries()
    queryClient.clear()
    api.restore()
    cleanup()
})

afterAll(() => {
    window.history.replaceState(null, '', '/')
})

function openApp(url: string) {
    act(() => {
        window.history.pushState(null, '', url)
        window.dispatchEvent(new PopStateEvent('popstate'))
    })
    renderComponent(
        <QueryClientProvider client={queryClient}>
            <App />
        </QueryClientProvider>
    )
}

function requested(expected: string) {
    const [path = '', query = ''] = expected.split('?', 2)
    const values = [...new URLSearchParams(query)]
    return api.requests.some(
        request =>
            request.path.endsWith(path) &&
            values.every(([name, value]) => request.query.get(name) === value)
    )
}

const PLAYER = {
    id: 1,
    leagues: [],
    nationalities: [],
    rosterName: 'Faker',
    slug: 'faker',
    socialLinks: [],
    stream: null,
    summoners: [
        {
            gameName: 'Hide on bush',
            id: 'puuid-1',
            rank: 'CHALLENGER',
            region: { code: 'KR', name: 'Korea' },
            tagLine: 'KR1',
        },
    ],
}

const FAILED = 'Failed to load data. Please try again later.'

const ROUTES: [url: string, shows: string, request: null | string][] = [
    [
        '/',
        'Track League of Legends pro players, builds and live games',
        '/champion-stats/popular',
    ],
    ['/leaderboards', FAILED, '/leaderboard'],
    ['/leaderboards/kr', FAILED, '/leaderboard?region=KR'],
    ['/player/faker', FAILED, '/players/faker'],
    ['/player/faker/stats', FAILED, '/players/faker'],
    ['/player/faker/records', FAILED, '/players/faker'],
    ['/player/faker/probuilds', FAILED, '/players/faker'],
    ['/player/faker/pentakills', FAILED, '/players/faker'],
    ['/player/faker/live', FAILED, '/players/faker'],
    ['/probuilds', 'Latest builds from professional players', '/probuilds'],
    ['/probuilds/patch/15.1', 'Patch 15.1 Pro Builds', '/probuilds'],
    ['/pentakills', FAILED, '/pentakills/videos'],
    ['/pros', FAILED, '/players'],
    ['/pros/mid', FAILED, '/players?role=mid'],
    ['/teams', FAILED, '/teams'],
    ['/teams/t1', FAILED, '/teams/t1'],
    ['/champions', 'Full roster of League of Legends', null],
    ['/champions/ahri', FAILED, null],
    ['/leagues', FAILED, '/leagues'],
    ['/leagues/lck', FAILED, '/leagues/lck'],
    ['/streams', FAILED, '/streams'],
    ['/live', 'Check if a summoner is currently in game', null],
    [
        '/esports',
        'Esports data is not available right now. Please try again shortly.',
        '/esports/schedule',
    ],
    ['/esports/match/1', FAILED, '/esports/matches/1'],
    ['/ghosts', FAILED, '/ghosts'],
    [
        '/create-profile',
        'Help us identify high ELO summoners and build the database',
        null,
    ],
    ['/search', 'Type at least 2 characters to search', null],
    ['/about', 'How Prosbase Works', null],
    ['/privacy-policy', 'Privacy Policy', null],
    ['/terms-of-service', 'Terms of Service', null],
    ['/cookies', 'Cookie Policy', null],
]

const DASHBOARD_ROUTES: [
    url: string,
    heading: string,
    request: null | string,
][] = [
    ['/dashboard', 'Dashboard', null],
    ['/dashboard/assign', 'Summoners', '/admin/summoners'],
    ['/dashboard/players', 'Players', '/admin/manual-players'],
    ['/dashboard/seasons', 'Seasons', '/admin/seasons'],
    ['/dashboard/pentakills', 'Pentakills', '/admin/pentakills'],
    [
        '/dashboard/pentakill-videos',
        'Pentakill Videos',
        '/admin/pentakill-videos',
    ],
    [
        '/dashboard/profile-requests',
        'Profile Requests',
        '/admin/profile-requests',
    ],
]

describe('App routes', () => {
    test.each(ROUTES)(
        '%s loads its own page inside the layout',
        async (url, shows, request) => {
            api = mockApi({}, { offline: true })

            openApp(url)

            expect(
                (await screen.findAllByText(shows, {}, { timeout: 5000 }))
                    .length
            ).toBeGreaterThan(0)
            expect(
                screen.getAllByRole('link', { name: 'Leaderboards' }).length
            ).toBeGreaterThan(0)
            expect(screen.queryByText('Page Not Found')).toBeNull()
            expect(screen.queryByText('Something went wrong.')).toBeNull()
            if (request)
                await waitFor(() => expect(requested(request)).toBe(true), {
                    timeout: 5000,
                })
        }
    )

    test.each([
        ['/player/faker', '/players/faker/overview'],
        ['/player/faker/stats', '/players/faker/stats'],
        ['/player/faker/records', '/players/faker/records'],
        ['/player/faker/probuilds', 'All Champions'],
        ['/player/faker/pentakills', '/players/faker/pentakills'],
    ])('%s asks for its own data', async (url, request) => {
        api = mockApi(
            {
                '/players/faker': PLAYER,
            },
            { offline: true }
        )

        openApp(url)

        await waitFor(
            () =>
                expect(
                    request.startsWith('/')
                        ? requested(request)
                        : screen.queryAllByText(request).length > 0
                ).toBe(true),
            {
                timeout: 5000,
            }
        )
    })

    test.each(DASHBOARD_ROUTES)(
        '%s loads its dashboard page for a signed-in admin',
        async (url, heading, request) => {
            api = mockApi(
                { '/admin/me': { authenticated: true } },
                { offline: true }
            )

            openApp(url)

            expect(
                await screen.findByRole(
                    'heading',
                    { level: 1, name: heading },
                    { timeout: 5000 }
                )
            ).toBeTruthy()
            expect(screen.getByRole('button', { name: 'Logout' })).toBeTruthy()
            expect(screen.queryByText('Something went wrong.')).toBeNull()
            if (request)
                await waitFor(() => expect(requested(request)).toBe(true))
        }
    )

    test('the dashboard login page renders on its own, outside the site layout', async () => {
        api = mockApi(
            { '/admin/me': { authenticated: false } },
            { offline: true }
        )

        openApp('/dashboard/login')

        expect(
            await screen.findByText('Admin Login', {}, { timeout: 5000 })
        ).toBeTruthy()
        expect(screen.queryByRole('link', { name: 'Leaderboards' })).toBeNull()
    })

    test('the stream overlay checks its key and renders without the site layout', async () => {
        api = mockApi({}, { offline: true })

        openApp('/stream-overlay?key=secret')

        await waitFor(() => expect(requested('/overlay/verify')).toBe(true), {
            timeout: 5000,
        })
        expect(
            api.requests
                .find(request => request.path.endsWith('/overlay/verify'))
                ?.query.get('key')
        ).toBe('secret')
        expect(screen.queryByRole('link', { name: 'Leaderboards' })).toBeNull()
    })
})

describe('App redirects', () => {
    test('an old top-level player link moves to /player/:slug and keeps its query and hash', async () => {
        api = mockApi({}, { offline: true })

        openApp('/faker?tab=stats#top')

        await waitFor(() =>
            expect(window.location.pathname).toBe('/player/faker')
        )
        expect(window.location.search).toBe('?tab=stats')
        expect(window.location.hash).toBe('#top')
    })

    test('an old /lol link drops the prefix', async () => {
        api = mockApi({}, { offline: true })

        openApp('/lol/pros/mid?x=1')

        await waitFor(() => expect(window.location.pathname).toBe('/pros/mid'))
        expect(window.location.search).toBe('?x=1')
    })

    test('a bare /lol link goes home', async () => {
        api = mockApi({}, { offline: true })

        openApp('/lol')

        await waitFor(() => expect(window.location.pathname).toBe('/'))
    })

    test('the old dashboard summoners page moves to assign', async () => {
        api = mockApi(
            { '/admin/me': { authenticated: true } },
            { offline: true }
        )

        openApp('/dashboard/summoners')

        await waitFor(() =>
            expect(window.location.pathname).toBe('/dashboard/assign')
        )
        expect(
            await screen.findByRole(
                'heading',
                { level: 1, name: 'Summoners' },
                { timeout: 5000 }
            )
        ).toBeTruthy()
    })

    test('a signed-out visitor to the dashboard is sent to login', async () => {
        api = mockApi(
            { '/admin/me': { authenticated: false } },
            { offline: true }
        )

        openApp('/dashboard/players')

        await waitFor(() =>
            expect(window.location.pathname).toBe('/dashboard/login')
        )
    })

    test('an unknown nested path is the not-found page', async () => {
        api = mockApi({}, { offline: true })

        openApp('/no/such/page')

        expect(await screen.findByText('Page Not Found')).toBeTruthy()
        expect(
            screen.getByRole('link', { name: 'Go Home' }).getAttribute('href')
        ).toBe('/')
    })
})
