import type {
    LeaderboardResponse,
    LeaderboardRow,
} from '@prosbase/shared/player'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter, Route, Routes } from 'react-router'

import { LocationProbe } from '@/test/location-probe.tsx'
import {
    type ApiRequest,
    mockApi,
    renderRoute,
    unavailable,
} from '@/test/render.tsx'

import { LeaderboardPage } from './leaderboard.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function leaderboardRequests(requests: ApiRequest[]) {
    return requests
        .filter(r => r.path.endsWith('/leaderboard'))
        .map(r => Object.fromEntries(r.query))
}

function page(
    rows: LeaderboardRow[],
    { hasNextPage = false, page = 1 } = {}
): LeaderboardResponse {
    return {
        data: rows,
        meta: {
            hasNextPage,
            hasPrevPage: page > 1,
            limit: 50,
            page,
            total: rows.length,
            totalPages: 1,
            version: 'v42',
        },
    }
}

function row(rosterName: string, leaguePoints: number): LeaderboardRow {
    return {
        leaguePoints,
        losses: 40,
        peakedLp: null,
        peakedRank: null,
        player: {
            id: leaguePoints,
            nationalities: [{ code: 'kr' }],
            photo: null,
            role: 'MID',
            rosterName,
            slug: rosterName.toLowerCase(),
            team: {
                leagues: [{ name: 'LCK', shortName: 'LCK', slug: 'lck' }],
                logo: null,
                name: 'T1',
                slug: 't1',
            },
        },
        rank: 'CHALLENGER',
        region: { code: 'KR' },
        wins: 60,
    }
}

function serve(answer: unknown) {
    const api = mockApi({ 'GET /leaderboard': answer })
    restoreFetch = api.restore
    return api
}

describe('LeaderboardPage', () => {
    test('lists the first page of players across all regions', async () => {
        const api = serve(page([row('Faker', 1500), row('Chovy', 1400)]))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByText('Chovy')).toBeDefined()
        expect(
            screen.getByRole('heading', { name: 'Leaderboard' })
        ).toBeDefined()
        expect(leaderboardRequests(api.requests)).toEqual([
            { limit: '50', page: '1' },
        ])
    })

    test('a region landing page filters by its region and names it', async () => {
        const api = serve(page([row('Faker', 1500)]))

        renderRoute(<LeaderboardPage />, {
            path: '/leaderboards/:region',
            url: '/leaderboards/kr',
        })

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(
            screen.getByRole('heading', {
                name: 'Korea Pro Player Leaderboard',
            })
        ).toBeDefined()
        expect(leaderboardRequests(api.requests)).toEqual([
            { limit: '50', page: '1', region: 'KR' },
        ])
    })

    test('an unknown region is a 404 page', async () => {
        serve(page([]))

        renderRoute(<LeaderboardPage />, {
            path: '/leaderboards/:region',
            url: '/leaderboards/mars',
        })

        expect(
            await screen.findByRole('heading', { name: 'Page Not Found' })
        ).toBeDefined()
    })

    test('filters in the address are applied, so a filtered leaderboard can be shared', async () => {
        const api = serve(page([row('Faker', 1500)]))

        renderRoute(<LeaderboardPage />, {
            path: '/leaderboards',
            url: '/leaderboards?region=KR&role=mid&role=support&country=KR&league=1&team=2&hasTeam=false&women=true',
        })

        await screen.findByText('Faker')
        expect(leaderboardRequests(api.requests)).toEqual([
            {
                country: 'KR',
                hasTeam: 'false',
                league: '1',
                limit: '50',
                page: '1',
                region: 'KR',
                role: 'mid,support',
                team: '2',
                women: 'true',
            },
        ])
        expect(
            screen
                .getByRole('button', { name: 'mid' })
                .getAttribute('aria-pressed')
        ).toBe('true')
        expect(
            screen
                .getByRole('button', { name: 'KR' })
                .getAttribute('aria-pressed')
        ).toBe('true')
    })

    test('filter values from the address that the page does not offer are ignored', async () => {
        const api = serve(page([row('Faker', 1500)]))

        renderRoute(<LeaderboardPage />, {
            path: '/leaderboards',
            url: '/leaderboards?region=MARS&role=carry&country=Narnia&league=lck&team=t1&hasTeam=maybe&women=yes',
        })

        await screen.findByText('Faker')
        expect(leaderboardRequests(api.requests)).toEqual([
            { limit: '50', page: '1' },
        ])
    })

    test('a filter change is written to the address', async () => {
        serve(page([row('Faker', 1500)]))
        renderRoute(
            <>
                <LeaderboardPage />
                <LocationProbe />
            </>,
            { path: '/leaderboards' }
        )
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'mid' }))
        fireEvent.click(screen.getByRole('button', { name: 'No Team' }))

        await waitFor(() =>
            expect(screen.getByLabelText('Current address').textContent).toBe(
                '/leaderboards?role=mid&hasTeam=false'
            )
        )
    })

    test('a region landing page keeps its region and takes other filters from the address', async () => {
        const api = serve(page([row('Faker', 1500)]))

        renderRoute(<LeaderboardPage />, {
            path: '/leaderboards/:region',
            url: '/leaderboards/kr?role=mid',
        })

        await screen.findByText('Faker')
        expect(leaderboardRequests(api.requests)).toEqual([
            { limit: '50', page: '1', region: 'KR', role: 'mid' },
        ])
    })

    test('roles, team and women filters become query params', async () => {
        const api = serve(page([row('Faker', 1500)]))
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'mid' }))
        fireEvent.click(screen.getByRole('button', { name: 'support' }))
        fireEvent.click(screen.getByRole('button', { name: 'No Team' }))
        fireEvent.click(
            screen.getByRole('button', { name: 'Women', pressed: false })
        )

        await waitFor(() =>
            expect(leaderboardRequests(api.requests).at(-1)).toEqual({
                hasTeam: 'false',
                limit: '50',
                page: '1',
                role: 'mid,support',
                women: 'true',
            })
        )
        expect(
            screen
                .getByRole('button', { name: 'mid' })
                .getAttribute('aria-pressed')
        ).toBe('true')
    })

    test('toggling regions on the main page combines them and ALL clears them', async () => {
        const api = serve(page([row('Faker', 1500)]))
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'KR' }))
        fireEvent.click(screen.getByRole('button', { name: 'EUW' }))
        await waitFor(() =>
            expect(leaderboardRequests(api.requests).at(-1)?.region).toBe(
                'KR,EUW'
            )
        )

        fireEvent.click(screen.getByRole('button', { name: 'ALL' }))
        await waitFor(() =>
            expect(
                leaderboardRequests(api.requests).at(-1)?.region
            ).toBeUndefined()
        )
    })

    test('region and team toggles say whether they are on, not only by colour', async () => {
        serve(page([row('Faker', 1500)]))
        const { queryClient } = renderRoute(<LeaderboardPage />, {
            path: '/leaderboards',
        })
        await screen.findByText('Faker')

        expect(
            screen.getByRole('button', { name: 'ALL', pressed: true })
        ).toBeTruthy()
        fireEvent.click(
            screen.getByRole('button', { name: 'KR', pressed: false })
        )
        expect(
            screen.getByRole('button', { name: 'KR', pressed: true })
        ).toBeTruthy()
        expect(
            screen.getByRole('button', { name: 'ALL', pressed: false })
        ).toBeTruthy()

        fireEvent.click(
            screen.getByRole('button', { name: 'Team', pressed: false })
        )
        expect(
            screen.getByRole('button', { name: 'Team', pressed: true })
        ).toBeTruthy()
        expect(
            screen.getByRole('button', { name: 'No Team', pressed: false })
        ).toBeTruthy()

        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('a region on a landing page navigates to that region instead of combining', async () => {
        const api = serve(page([row('Faker', 1500)]))
        renderRoute(<LeaderboardPage />, {
            path: '/leaderboards/:region',
            url: '/leaderboards/kr',
        })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'EUW' }))

        expect(
            await screen.findByRole('heading', {
                name: 'Europe West Pro Player Leaderboard',
            })
        ).toBeDefined()
        expect(leaderboardRequests(api.requests).at(-1)?.region).toBe('EUW')
    })

    test('Load More asks for the next page of the same ranking snapshot', async () => {
        const api = serve((request: ApiRequest) =>
            request.query.get('page') === '2'
                ? page([row('Chovy', 1400)], { page: 2 })
                : page([row('Faker', 1500)], { hasNextPage: true })
        )
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Load More' }))

        expect(await screen.findByText('Chovy')).toBeDefined()
        expect(screen.getByText('Faker')).toBeDefined()
        expect(leaderboardRequests(api.requests).at(-1)).toEqual({
            limit: '50',
            page: '2',
            version: 'v42',
        })
        await waitFor(() =>
            expect(
                screen.queryByRole('button', { name: 'Load More' })
            ).toBeNull()
        )
    })

    test('a failed next page keeps the loaded ranking and retries just that page', async () => {
        let failNext = true
        serve((request: ApiRequest) => {
            if (request.query.get('page') !== '2')
                return page([row('Faker', 1500)], { hasNextPage: true })
            return failNext
                ? unavailable()
                : page([row('Chovy', 1400)], { page: 2 })
        })
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Load More' }))
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Could not load more'
        )
        expect(screen.getByText('Faker')).toBeDefined()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByText('Chovy')).toBeDefined()
    })

    test('says so when no player matches', async () => {
        serve(page([]))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })

        expect(await screen.findByText('No players found')).toBeDefined()
    })

    test('reports a failed load instead of an empty list', async () => {
        serve(() => Response.json({ error: 'boom' }, { status: 500 }))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        expect(screen.queryByText('No players found')).toBeNull()
    })

    async function pick(placeholder: string, option: RegExp) {
        fireEvent.click(
            screen.getByRole('button', { name: new RegExp(placeholder) })
        )
        fireEvent.click(
            await screen.findByRole(
                'option',
                { name: option },
                { timeout: 2000 }
            )
        )
    }

    test('countries, leagues and teams picked from their lists become query params', async () => {
        const api = mockApi({
            'GET /countries': {
                data: [{ code: 'KR', name: 'South Korea' }],
                meta: { hasNextPage: false, page: 1 },
            },
            'GET /leaderboard': page([row('Faker', 1500)]),
            'GET /leagues': {
                data: [
                    {
                        id: 3,
                        name: 'League of Legends Champions Korea',
                        shortName: 'LCK',
                    },
                ],
                meta: { hasNextPage: false, page: 1 },
            },
            'GET /teams': {
                data: [
                    {
                        id: 5,
                        leagues: [{ name: 'LCK' }],
                        logo: null,
                        name: 'T1',
                    },
                ],
                meta: { hasNextPage: false, page: 1 },
            },
        })
        restoreFetch = api.restore
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        await pick('Select country', /South Korea/)
        await waitFor(() =>
            expect(leaderboardRequests(api.requests).at(-1)).toMatchObject({
                country: 'KR',
            })
        )
        await pick('Select league', /LCK/)
        await waitFor(() =>
            expect(leaderboardRequests(api.requests).at(-1)).toMatchObject({
                country: 'KR',
                league: '3',
            })
        )
        await pick('Select team', /T1/)

        await waitFor(() =>
            expect(leaderboardRequests(api.requests).at(-1)).toEqual({
                country: 'KR',
                league: '3',
                limit: '50',
                page: '1',
                team: '5',
            })
        )

        for (const clear of screen.getAllByRole('button', { name: /clear/i }))
            expect(clear.className).toContain('size-6')
    })

    test('picking a player opens their page', async () => {
        const players = {
            data: [
                {
                    photo: null,
                    rosterName: 'Faker',
                    slug: 'faker',
                    team: { name: 'T1' },
                },
            ],
        }
        restoreFetch = mockApi({
            'GET /leaderboard': page([row('Chovy', 1400)]),
            'GET /players': players,
        }).restore
        render(
            <QueryClientProvider
                client={
                    new QueryClient({
                        defaultOptions: { queries: { retry: false } },
                    })
                }>
                <MemoryRouter initialEntries={['/leaderboards']}>
                    <Routes>
                        <Route
                            element={<LeaderboardPage />}
                            path="/leaderboards"
                        />
                        <Route
                            element={<p>player page</p>}
                            path="/player/:slug"
                        />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>
        )
        await screen.findByText('Chovy')

        await pick('Select player', /Faker/)

        expect(await screen.findByText('player page')).toBeDefined()
    })
})
