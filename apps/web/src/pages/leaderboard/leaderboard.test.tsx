import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import type { LeaderboardResponse, LeaderboardRow } from '@prosbase/shared'

import { mockApi, renderRoute, type ApiRequest } from '@/test/render.tsx'
import { LeaderboardPage } from './leaderboard.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function row(rosterName: string, leaguePoints: number): LeaderboardRow {
    return {
        rank: 'CHALLENGER',
        leaguePoints,
        wins: 60,
        losses: 40,
        peakedLp: null,
        peakedRank: null,
        region: { code: 'KR' },
        player: {
            id: leaguePoints,
            rosterName,
            slug: rosterName.toLowerCase(),
            photo: null,
            role: 'MID',
            nationalities: [{ code: 'kr' }],
            team: { name: 'T1', logo: null, slug: 't1', leagues: [{ name: 'LCK', shortName: 'LCK', slug: 'lck' }] },
        },
    }
}

function page(rows: LeaderboardRow[], { page = 1, hasNextPage = false } = {}): LeaderboardResponse {
    return {
        data: rows,
        meta: { page, limit: 50, total: rows.length, totalPages: 1, hasNextPage, hasPrevPage: page > 1, version: 'v42' },
    }
}

function serve(answer: unknown) {
    const api = mockApi({ 'GET /leaderboard': answer })
    restoreFetch = api.restore
    return api
}

function leaderboardRequests(requests: ApiRequest[]) {
    return requests.filter((r) => r.path.endsWith('/leaderboard')).map((r) => Object.fromEntries(r.query))
}

describe('LeaderboardPage', () => {
    test('lists the first page of players across all regions', async () => {
        const api = serve(page([row('Faker', 1500), row('Chovy', 1400)]))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByText('Chovy')).toBeDefined()
        expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeDefined()
        expect(leaderboardRequests(api.requests)).toEqual([{ page: '1', limit: '50' }])
    })

    test('a region landing page filters by its region and names it', async () => {
        const api = serve(page([row('Faker', 1500)]))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards/:region', url: '/leaderboards/kr' })

        expect(await screen.findByText('Faker')).toBeDefined()
        expect(screen.getByRole('heading', { name: 'Korea Pro Player Leaderboard' })).toBeDefined()
        expect(leaderboardRequests(api.requests)).toEqual([{ region: 'KR', page: '1', limit: '50' }])
    })

    test('an unknown region is a 404 page', async () => {
        serve(page([]))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards/:region', url: '/leaderboards/mars' })

        expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeDefined()
    })

    test('roles, team and women filters become query params', async () => {
        const api = serve(page([row('Faker', 1500)]))
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'mid' }))
        fireEvent.click(screen.getByRole('button', { name: 'support' }))
        fireEvent.click(screen.getByRole('button', { name: 'No Team' }))
        // The tooltip trigger wraps the toggle in a second element named after it.
        fireEvent.click(screen.getByRole('button', { name: 'Women', pressed: false }))

        await waitFor(() =>
            expect(leaderboardRequests(api.requests).at(-1)).toEqual({
                role: 'mid,support',
                hasTeam: 'false',
                women: 'true',
                page: '1',
                limit: '50',
            }),
        )
        expect(screen.getByRole('button', { name: 'mid' }).getAttribute('aria-pressed')).toBe('true')
    })

    test('toggling regions on the main page combines them and ALL clears them', async () => {
        const api = serve(page([row('Faker', 1500)]))
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'KR' }))
        fireEvent.click(screen.getByRole('button', { name: 'EUW' }))
        await waitFor(() => expect(leaderboardRequests(api.requests).at(-1)?.region).toBe('KR,EUW'))

        fireEvent.click(screen.getByRole('button', { name: 'ALL' }))
        await waitFor(() => expect(leaderboardRequests(api.requests).at(-1)?.region).toBeUndefined())
    })

    test('a region on a landing page navigates to that region instead of combining', async () => {
        const api = serve(page([row('Faker', 1500)]))
        renderRoute(<LeaderboardPage />, { path: '/leaderboards/:region', url: '/leaderboards/kr' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'EUW' }))

        expect(await screen.findByRole('heading', { name: 'Europe West Pro Player Leaderboard' })).toBeDefined()
        expect(leaderboardRequests(api.requests).at(-1)?.region).toBe('EUW')
    })

    test('Load More asks for the next page of the same ranking snapshot', async () => {
        const api = serve((request: ApiRequest) =>
            request.query.get('page') === '2' ? page([row('Chovy', 1400)], { page: 2 }) : page([row('Faker', 1500)], { hasNextPage: true }),
        )
        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })
        await screen.findByText('Faker')

        fireEvent.click(screen.getByRole('button', { name: 'Load More' }))

        expect(await screen.findByText('Chovy')).toBeDefined()
        expect(screen.getByText('Faker')).toBeDefined()
        expect(leaderboardRequests(api.requests).at(-1)).toEqual({ page: '2', version: 'v42', limit: '50' })
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Load More' })).toBeNull())
    })

    test('says so when no player matches', async () => {
        serve(page([]))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })

        expect(await screen.findByText('No players found')).toBeDefined()
    })

    test('reports a failed load instead of an empty list', async () => {
        serve(() => Response.json({ error: 'boom' }, { status: 500 }))

        renderRoute(<LeaderboardPage />, { path: '/leaderboards' })

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByText('No players found')).toBeNull()
    })
})
