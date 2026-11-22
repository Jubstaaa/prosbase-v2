import { afterEach, describe, expect, test } from 'bun:test'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { EsportsStandings } from '@prosbase/shared'

import { esportsEvent, esportsSchedule, esportsTeam } from '@/test/esports-schedule.ts'
import { mockApi, renderRoute, type ApiRequest, unavailable } from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'
import { LeagueDetailPage } from './league-detail.tsx'
import { LeaguesPage } from './leagues.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

const LCK = { slug: 'lck', name: 'LoL Champions Korea', teams: [{ id: 1, name: 'T1', logo: null }] }
const LEC = { slug: 'lec', name: 'LoL EMEA Championship', teams: [] }

describe('LeaguesPage', () => {
    function renderLeagues() {
        return renderRoute(
            <InViewport>
                <LeaguesPage />
            </InViewport>,
            { path: '/leagues' },
        )
    }

    function leagueRequests() {
        return api.requests.filter((request) => request.path.endsWith('/leagues')).map((request) => Object.fromEntries(request.query))
    }

    test('lists leagues with their team count, linking to each league', async () => {
        api = mockApi({ '/leagues': { data: [LCK, LEC], meta: { page: 1, hasNextPage: false } } })

        renderLeagues()

        const lck = await screen.findByRole('link', { name: /LoL Champions Korea/ })
        expect(lck.getAttribute('href')).toBe('/leagues/lck')
        expect(lck.textContent).toContain('1Teams')
        expect(screen.getByRole('link', { name: /LoL EMEA Championship/ }).textContent).toContain('0Teams')
    })

    test('a failed next page keeps the loaded leagues and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/leagues': (request: ApiRequest) => {
                if (request.query.get('page') !== '2') return { data: [LCK], meta: { page: 1, hasNextPage: true } }
                return failNext ? unavailable() : { data: [LEC], meta: { page: 2, hasNextPage: false } }
            },
        })
        renderLeagues()

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))
        expect((await screen.findByRole('alert')).textContent).toContain('Could not load more')

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByRole('link', { name: /LoL EMEA Championship/ })).toBeTruthy()
    })

    test('search is sent once typing pauses, and more pages load on request', async () => {
        api = mockApi({
            '/leagues': (request: ApiRequest) =>
                request.query.get('page') === '2'
                    ? { data: [LEC], meta: { page: 2, hasNextPage: false } }
                    : { data: [LCK], meta: { page: 1, hasNextPage: true } },
        })
        renderLeagues()

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search leagues' }), { target: { value: 'lo' } })
        await waitFor(() => expect(leagueRequests()).toHaveLength(2), { timeout: 2000 })
        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))

        expect(await screen.findByRole('link', { name: /LoL EMEA Championship/ })).toBeTruthy()
        expect(leagueRequests()).toEqual([
            { page: '1', limit: '6' },
            { page: '1', limit: '6', search: 'lo' },
            { page: '2', limit: '6', search: 'lo' },
        ])
    })

    test('says when there are no leagues, and reports a failed load as an error', async () => {
        api = mockApi({ '/leagues': { data: [], meta: { page: 1, hasNextPage: false } } })
        renderLeagues()
        expect(await screen.findByText('No leagues found')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({}, { offline: true })
        renderLeagues()
        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })
})

const LEAGUE_DETAIL = {
    slug: 'lck',
    name: 'LoL Champions Korea',
    shortName: 'LCK',
    regionCode: 'KR',
    teams: [
        { id: 1, slug: 't1', name: 'T1', shortName: 'T1', logo: null, regionCode: 'KR' },
        { id: 2, slug: 'gen', name: 'Gen.G', shortName: null, logo: null, regionCode: null },
    ],
    topPlayers: [
        {
            rank: 'CHALLENGER',
            leaguePoints: 1500,
            wins: 60,
            losses: 40,
            region: { code: 'KR' },
            player: { id: 7, slug: 'faker', rosterName: 'Faker', role: 'MIDDLE', photo: null, nationalities: [], team: null },
        },
    ],
}

const standings = (tournamentId: string, team: string): EsportsStandings => ({
    tournamentId,
    stages: [
        {
            name: 'Regular Season',
            slug: 'regular',
            sections: [
                {
                    name: 'Regular Season',
                    rankings: [
                        {
                            ordinal: 1,
                            team: { id: team, name: team, code: team, image: null, prosbaseSlug: team.toLowerCase() },
                            record: { wins: 9, losses: 1 },
                        },
                    ],
                    matches: [],
                },
            ],
        },
    ],
})

describe('LeagueDetailPage', () => {
    function renderLeague() {
        return renderRoute(<LeagueDetailPage />, { path: '/leagues/:slug', url: '/leagues/lck' })
    }

    test('shows the league, its top players and its teams', async () => {
        api = mockApi({ '/leagues/lck': LEAGUE_DETAIL, '/esports/tournaments': [], '/esports/schedule': unavailable() })

        renderLeague()

        expect(await screen.findByRole('heading', { level: 1, name: 'LoL Champions Korea' })).toBeTruthy()
        expect(screen.getByRole('heading', { level: 2, name: 'Top 3 Players in LoL Champions Korea' })).toBeTruthy()
        expect(screen.getByRole('heading', { level: 2, name: 'Teams' })).toBeTruthy()
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
        expect(screen.getAllByRole('link', { name: /Faker/ })[0]?.getAttribute('href')).toBe('/player/faker')
        expect(screen.getByRole('link', { name: /T1/ }).getAttribute('href')).toBe('/teams/t1')
        expect(screen.getByRole('link', { name: /Gen\.G/ }).textContent).toContain('Team')
        expect(screen.queryByRole('heading', { name: /Esports/ })).toBeNull()
    })

    test("shows the league's stage matches and the standings of the tournament being played", async () => {
        api = mockApi({
            '/leagues/lck': LEAGUE_DETAIL,
            '/esports/tournaments': [
                {
                    league: { slug: 'lck-esports', name: 'LCK', image: null },
                    prosbaseSlugs: ['lck'],
                    tournaments: [
                        { id: 'next-year', slug: 'next', label: 'LCK 2099', startDate: '2099-01-01', endDate: '2099-06-01' },
                        { id: 'now', slug: 'now', label: 'LCK Split 2', startDate: '2026-01-01', endDate: '2026-12-01' },
                    ],
                },
            ],
            '/esports/tournaments/now/standings': standings('now', 'T1'),
            '/esports/tournaments/next-year/standings': standings('next-year', 'GEN'),
            '/esports/schedule': esportsSchedule({
                upcoming: [esportsEvent('m1', 'unstarted', 'lck-esports', [esportsTeam('T1', 't1'), esportsTeam('GEN', 'gen')])],
                recent: [
                    esportsEvent('m2', 'completed', 'lck-esports', [esportsTeam('HLE', 'hle', 2), esportsTeam('DK', 'dk', 0)]),
                    esportsEvent('m3', 'completed', 'lec', [esportsTeam('G2', 'g2', 2), esportsTeam('FNC', 'fnc', 1)]),
                ],
            }),
        })
        renderLeague()

        expect(await screen.findByRole('heading', { name: 'Esports LCK' })).toBeTruthy()
        const upcoming = (await screen.findByRole('heading', { name: 'Live & upcoming' })).parentElement ?? document.body
        expect(within(upcoming).getByRole('link').getAttribute('href')).toBe('/esports/match/m1')
        const recent = screen.getByRole('heading', { name: 'Recent results' }).parentElement ?? document.body
        expect(
            within(recent)
                .getAllByRole('link')
                .map((link) => link.getAttribute('href')),
        ).toEqual(['/esports/match/m2'])

        expect(screen.getByRole('button', { name: 'LCK Split 2' }).getAttribute('aria-pressed')).toBe('true')
        const table = () => screen.getByRole('heading', { name: 'Regular Season' }).parentElement ?? document.body
        await screen.findByRole('heading', { name: 'Regular Season' })
        expect(within(table()).getByRole('link').getAttribute('href')).toBe('/teams/t1')
        expect(within(table()).getByText('9–1')).toBeTruthy()

        act(() => screen.getByRole('button', { name: 'LCK 2099' }).click())
        await waitFor(() => expect(within(table()).getByRole('link').getAttribute('href')).toBe('/teams/gen'))
    })

    test('an unknown league is a 404 page', async () => {
        api = mockApi({ '/leagues/lck': () => Response.json({ error: 'League not found' }, { status: 404 }) })

        renderLeague()

        expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeDefined()
    })

    test('a server error is reported as a failure, not a missing league, and Try Again asks again', async () => {
        let calls = 0
        api = mockApi(
            {
                '/leagues/lck': () => {
                    calls += 1
                    return unavailable()
                },
            },
            { offline: true },
        )

        renderLeague()

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByRole('heading', { name: 'Page Not Found' })).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
        await waitFor(() => expect(calls).toBe(2))
    })
})
