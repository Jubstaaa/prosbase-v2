import type { EsportsStandings } from '@prosbase/shared/esports'

import {
    act,
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import {
    esportsEvent,
    esportsSchedule,
    esportsTeam,
} from '@/test/esports-schedule.ts'
import {
    type ApiRequest,
    mockApi,
    renderRoute,
    unavailable,
} from '@/test/render.tsx'
import { InViewport } from '@/test/viewport.tsx'

import { LeagueDetailPage } from './league-detail.tsx'
import { LeaguesPage } from './leagues.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

const LCK = {
    name: 'LoL Champions Korea',
    slug: 'lck',
    teams: [{ id: 1, logo: null, name: 'T1' }],
}
const LEC = { name: 'LoL EMEA Championship', slug: 'lec', teams: [] }

describe('LeaguesPage', () => {
    function renderLeagues() {
        return renderRoute(
            <InViewport>
                <LeaguesPage />
            </InViewport>,
            { path: '/leagues' }
        )
    }

    function leagueRequests() {
        return api.requests
            .filter(request => request.path.endsWith('/leagues'))
            .map(request => Object.fromEntries(request.query))
    }

    test('lists leagues with their team count, linking to each league', async () => {
        api = mockApi({
            '/leagues': {
                data: [LCK, LEC],
                meta: { hasNextPage: false, page: 1 },
            },
        })

        renderLeagues()

        const lck = await screen.findByRole('link', {
            name: /LoL Champions Korea/,
        })
        expect(lck.getAttribute('href')).toBe('/leagues/lck')
        expect(lck.textContent).toContain('1Teams')
        expect(
            screen.getByRole('link', { name: /LoL EMEA Championship/ })
                .textContent
        ).toContain('0Teams')
    })

    test('a failed next page keeps the loaded leagues and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/leagues': (request: ApiRequest) => {
                if (request.query.get('page') !== '2')
                    return { data: [LCK], meta: { hasNextPage: true, page: 1 } }
                return failNext
                    ? unavailable()
                    : { data: [LEC], meta: { hasNextPage: false, page: 2 } }
            },
        })
        renderLeagues()

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Could not load more'
        )

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(
            await screen.findByRole('link', { name: /LoL EMEA Championship/ })
        ).toBeTruthy()
    })

    test('search is sent once typing pauses, and more pages load on request', async () => {
        api = mockApi({
            '/leagues': (request: ApiRequest) =>
                request.query.get('page') === '2'
                    ? { data: [LEC], meta: { hasNextPage: false, page: 2 } }
                    : { data: [LCK], meta: { hasNextPage: true, page: 1 } },
        })
        renderLeagues()

        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search leagues' }),
            { target: { value: 'lo' } }
        )
        await waitFor(() => expect(leagueRequests()).toHaveLength(2), {
            timeout: 2000,
        })
        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )

        expect(
            await screen.findByRole('link', { name: /LoL EMEA Championship/ })
        ).toBeTruthy()
        expect(leagueRequests()).toEqual([
            { limit: '6', page: '1' },
            { limit: '6', page: '1', search: 'lo' },
            { limit: '6', page: '2', search: 'lo' },
        ])
    })

    test('says when there are no leagues, and reports a failed load as an error', async () => {
        api = mockApi({
            '/leagues': { data: [], meta: { hasNextPage: false, page: 1 } },
        })
        renderLeagues()
        expect(await screen.findByText('No leagues found')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({}, { offline: true })
        renderLeagues()
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
    })
})

const LEAGUE_DETAIL = {
    name: 'LoL Champions Korea',
    regionCode: 'KR',
    shortName: 'LCK',
    slug: 'lck',
    teams: [
        {
            id: 1,
            logo: null,
            name: 'T1',
            regionCode: 'KR',
            shortName: 'T1',
            slug: 't1',
        },
        {
            id: 2,
            logo: null,
            name: 'Gen.G',
            regionCode: null,
            shortName: null,
            slug: 'gen',
        },
    ],
    topPlayers: [
        {
            leaguePoints: 1500,
            losses: 40,
            player: {
                id: 7,
                nationalities: [],
                photo: null,
                role: 'MIDDLE',
                rosterName: 'Faker',
                slug: 'faker',
                team: null,
            },
            rank: 'CHALLENGER',
            region: { code: 'KR' },
            wins: 60,
        },
    ],
}

const standings = (tournamentId: string, team: string): EsportsStandings => ({
    stages: [
        {
            name: 'Regular Season',
            sections: [
                {
                    matches: [],
                    name: 'Regular Season',
                    rankings: [
                        {
                            ordinal: 1,
                            record: { losses: 1, wins: 9 },
                            team: {
                                code: team,
                                id: team,
                                image: null,
                                name: team,
                                prosbaseSlug: team.toLowerCase(),
                            },
                        },
                    ],
                },
            ],
            slug: 'regular',
        },
    ],
    tournamentId,
})

describe('LeagueDetailPage', () => {
    function renderLeague() {
        return renderRoute(<LeagueDetailPage />, {
            path: '/leagues/:slug',
            url: '/leagues/lck',
        })
    }

    test('shows the league, its top players and its teams', async () => {
        api = mockApi({
            '/esports/schedule': unavailable(),
            '/esports/tournaments': [],
            '/leagues/lck': LEAGUE_DETAIL,
        })

        renderLeague()

        expect(
            await screen.findByRole('heading', {
                level: 1,
                name: 'LoL Champions Korea',
            })
        ).toBeTruthy()
        expect(
            screen.getByRole('heading', {
                level: 2,
                name: 'Top 3 Players in LoL Champions Korea',
            })
        ).toBeTruthy()
        expect(
            screen.getByRole('heading', { level: 2, name: 'Teams' })
        ).toBeTruthy()
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
        expect(
            screen
                .getAllByRole('link', { name: /Faker/ })[0]
                ?.getAttribute('href')
        ).toBe('/player/faker')
        expect(
            screen.getByRole('link', { name: /T1/ }).getAttribute('href')
        ).toBe('/teams/t1')
        expect(
            screen.getByRole('link', { name: /Gen\.G/ }).textContent
        ).toContain('Team')
        expect(screen.queryByRole('heading', { name: /Esports/ })).toBeNull()
    })

    test("shows the league's stage matches and the standings of the tournament being played", async () => {
        api = mockApi({
            '/esports/schedule': esportsSchedule({
                recent: [
                    esportsEvent('m2', 'completed', 'lck-esports', [
                        esportsTeam('HLE', 'hle', 2),
                        esportsTeam('DK', 'dk', 0),
                    ]),
                    esportsEvent('m3', 'completed', 'lec', [
                        esportsTeam('G2', 'g2', 2),
                        esportsTeam('FNC', 'fnc', 1),
                    ]),
                ],
                upcoming: [
                    esportsEvent('m1', 'unstarted', 'lck-esports', [
                        esportsTeam('T1', 't1'),
                        esportsTeam('GEN', 'gen'),
                    ]),
                ],
            }),
            '/esports/tournaments': [
                {
                    league: { image: null, name: 'LCK', slug: 'lck-esports' },
                    prosbaseSlugs: ['lck'],
                    tournaments: [
                        {
                            endDate: '2099-06-01',
                            id: 'next-year',
                            label: 'LCK 2099',
                            slug: 'next',
                            startDate: '2099-01-01',
                        },
                        {
                            endDate: '2026-12-01',
                            id: 'now',
                            label: 'LCK Split 2',
                            slug: 'now',
                            startDate: '2026-01-01',
                        },
                    ],
                },
            ],
            '/esports/tournaments/next-year/standings': standings(
                'next-year',
                'GEN'
            ),
            '/esports/tournaments/now/standings': standings('now', 'T1'),
            '/leagues/lck': LEAGUE_DETAIL,
        })
        renderLeague()

        expect(
            await screen.findByRole('heading', { name: 'Esports LCK' })
        ).toBeTruthy()
        const upcoming =
            (await screen.findByRole('heading', { name: 'Live & upcoming' }))
                .parentElement ?? document.body
        expect(within(upcoming).getByRole('link').getAttribute('href')).toBe(
            '/esports/match/m1'
        )
        const recent =
            screen.getByRole('heading', { name: 'Recent results' })
                .parentElement ?? document.body
        expect(
            within(recent)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/esports/match/m2'])

        expect(
            screen
                .getByRole('button', { name: 'LCK Split 2' })
                .getAttribute('aria-pressed')
        ).toBe('true')
        const table = () =>
            screen.getByRole('heading', { name: 'Regular Season' })
                .parentElement ?? document.body
        await screen.findByRole('heading', { name: 'Regular Season' })
        expect(within(table()).getByRole('link').getAttribute('href')).toBe(
            '/teams/t1'
        )
        expect(within(table()).getByText('9–1')).toBeTruthy()

        act(() => screen.getByRole('button', { name: 'LCK 2099' }).click())
        await waitFor(() =>
            expect(within(table()).getByRole('link').getAttribute('href')).toBe(
                '/teams/gen'
            )
        )
    })

    test('an unknown league is a 404 page', async () => {
        api = mockApi({
            '/leagues/lck': () =>
                Response.json({ error: 'League not found' }, { status: 404 }),
        })

        renderLeague()

        expect(
            await screen.findByRole('heading', { name: 'Page Not Found' })
        ).toBeDefined()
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
            { offline: true }
        )

        renderLeague()

        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
        expect(
            screen.queryByRole('heading', { name: 'Page Not Found' })
        ).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
        await waitFor(() => expect(calls).toBe(2))
    })
})
