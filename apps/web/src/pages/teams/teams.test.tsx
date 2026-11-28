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

import { TeamDetailPage } from './team-detail.tsx'
import { TeamsPage } from './teams.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

function teamsRequests() {
    return api.requests
        .filter(request => request.path.endsWith('/teams'))
        .map(request => Object.fromEntries(request.query))
}

const T1 = { leagues: [{ name: 'LCK' }], logo: null, name: 'T1', slug: 't1' }
const FREE = { leagues: [], logo: null, name: 'Free Agents', slug: 'free' }

describe('TeamsPage', () => {
    function renderTeams() {
        return renderRoute(
            <InViewport>
                <TeamsPage />
            </InViewport>,
            { path: '/teams' }
        )
    }

    test('lists teams with their league, linking to each team', async () => {
        api = mockApi({
            '/teams': {
                data: [T1, FREE],
                meta: { hasNextPage: false, page: 1 },
            },
        })

        renderTeams()

        const t1 = await screen.findByRole('link', { name: /T1/ })
        expect(t1.getAttribute('href')).toBe('/teams/t1')
        expect(t1.textContent).toContain('LCK')
        expect(
            screen.getByRole('link', { name: /Free Agents/ }).textContent
        ).toContain('No League')
        expect(teamsRequests()).toEqual([{ limit: '50', page: '1' }])
    })

    test('a league picked from the filter narrows the list to that league', async () => {
        api = mockApi({
            '/leagues': {
                data: [
                    {
                        name: 'LoL Champions Korea',
                        shortName: 'LCK',
                        slug: 'lck',
                    },
                ],
                meta: { hasNextPage: false, page: 1 },
            },
            '/teams': { data: [T1], meta: { hasNextPage: false, page: 1 } },
        })
        renderTeams()
        await screen.findByRole('link', { name: /T1/ })

        fireEvent.click(screen.getByRole('button', { name: /League/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'LCK' }))

        await waitFor(() =>
            expect(teamsRequests().at(-1)).toEqual({
                league: 'lck',
                limit: '50',
                page: '1',
            })
        )
    })

    test('search is sent once typing pauses', async () => {
        api = mockApi({
            '/teams': { data: [T1], meta: { hasNextPage: false, page: 1 } },
        })
        renderTeams()
        await screen.findByRole('link', { name: /T1/ })

        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search teams' }),
            { target: { value: 't' } }
        )
        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search teams' }),
            { target: { value: 't1' } }
        )

        await waitFor(() => expect(teamsRequests()).toHaveLength(2), {
            timeout: 2000,
        })
        expect(teamsRequests()[1]).toEqual({
            limit: '50',
            page: '1',
            search: 't1',
        })
    })

    test('load more fetches the next page', async () => {
        api = mockApi({
            '/teams': (request: ApiRequest) =>
                request.query.get('page') === '2'
                    ? { data: [FREE], meta: { hasNextPage: false, page: 2 } }
                    : { data: [T1], meta: { hasNextPage: true, page: 1 } },
        })
        renderTeams()

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )

        expect(
            await screen.findByRole('link', { name: /Free Agents/ })
        ).toBeTruthy()
        expect(screen.queryByRole('button', { name: 'Load More' })).toBeNull()
    })

    test('a failed next page keeps the loaded teams and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/teams': (request: ApiRequest) => {
                if (request.query.get('page') !== '2')
                    return { data: [T1], meta: { hasNextPage: true, page: 1 } }
                return failNext
                    ? unavailable()
                    : { data: [FREE], meta: { hasNextPage: false, page: 2 } }
            },
        })
        renderTeams()

        fireEvent.click(
            await screen.findByRole('button', { name: 'Load More' })
        )
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Could not load more'
        )
        expect(screen.getByRole('link', { name: /T1/ })).toBeTruthy()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(
            await screen.findByRole('link', { name: /Free Agents/ })
        ).toBeTruthy()
    })

    test('says when there are no teams, and reports a failed load as an error', async () => {
        api = mockApi({
            '/teams': { data: [], meta: { hasNextPage: false, page: 1 } },
        })
        renderTeams()
        expect(await screen.findByText('No teams found')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({}, { offline: true })
        renderTeams()
        expect((await screen.findByRole('alert')).textContent).toContain(
            'Failed to load'
        )
    })
})

const player = (
    id: number,
    rosterName: string,
    role: null | string,
    summoner: null | object = null
) => ({
    id,
    nationalities: ['KR'],
    photo: null,
    role,
    rosterName,
    slug: rosterName.toLowerCase(),
    summoner,
})

const TEAM_DETAIL = {
    leagues: [
        { id: 1, name: 'LoL Champions Korea', shortName: 'LCK', slug: 'lck' },
    ],
    logo: null,
    name: 'T1',
    players: [
        player(1, 'Keria', 'SUPPORT'),
        player(2, 'Faker', 'mid', {
            leaguePoints: 1500,
            losses: 50,
            rank: 'CHALLENGER',
            region: 'KR',
            wins: 100,
        }),
        player(3, 'kkOma', 'COACH'),
        player(4, 'Doran', 'TOP'),
    ],
    shortName: 'T1',
    slug: 't1',
    socialLinks: [{ link: 'https://x.com/T1LoL', platform: 'TWITTER' }],
}

describe('TeamDetailPage', () => {
    function renderTeam() {
        return renderRoute(<TeamDetailPage />, {
            path: '/teams/:slug',
            url: '/teams/t1',
        })
    }

    function section(title: string) {
        const heading = screen.getByRole('heading', { name: title })
        const element = heading.parentElement
        if (!element) throw new Error(`No section around ${title}`)
        return element
    }

    test('shows the roster in lane order with staff apart, its leagues and its links', async () => {
        api = mockApi({
            '/esports/schedule': esportsSchedule({}),
            '/teams/t1': TEAM_DETAIL,
        })

        renderTeam()

        await screen.findByRole('heading', { name: 'Players' })
        const roster = within(section('Players'))
            .getAllByRole('link')
            .map(link => link.textContent)
        expect(roster).toEqual(['Doran', 'Faker', 'Keria'])
        expect(
            within(section('Staff & Other Roles')).getByRole('link').textContent
        ).toBe('kkOma')
        expect(
            within(section('Players')).getAllByText('1500 LP').length
        ).toBeGreaterThan(0)
        expect(
            screen
                .getAllByRole('link', { name: /LoL Champions Korea|LCK/ })[0]
                ?.getAttribute('href')
        ).toBe('/leagues/lck')
        expect(
            screen.getByRole('link', { name: 'Twitter' }).getAttribute('href')
        ).toBe('https://x.com/T1LoL')
        expect(
            screen.queryByRole('heading', { name: 'Esports Matches' })
        ).toBeNull()
    })

    test("lists the team's next and last stage matches and lets the visitor follow the team", async () => {
        api = mockApi({
            '/esports/schedule': esportsSchedule({
                recent: [
                    esportsEvent('other', 'completed', 'lck', [
                        esportsTeam('HLE', 'hle'),
                        esportsTeam('DK', 'dk'),
                    ]),
                    esportsEvent('last', 'completed', 'lck', [
                        esportsTeam('T1', 't1', 2),
                        esportsTeam('KT', 'kt', 1),
                    ]),
                ],
                upcoming: [
                    esportsEvent('next', 'unstarted', 'lck', [
                        esportsTeam('T1', 't1'),
                        esportsTeam('GEN', 'gen'),
                    ]),
                ],
            }),
            '/teams/t1': TEAM_DETAIL,
        })
        renderTeam()

        await screen.findByRole('heading', { name: 'Esports Matches' })
        const matches =
            section('Esports Matches').parentElement ?? document.body
        expect(
            within(matches)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/esports/match/next', '/esports/match/last'])

        const follow = within(matches).getByRole('button', {
            name: 'Follow T1',
        })
        act(() => follow.click())
        const unfollow = within(matches).getByRole('button', {
            name: 'Unfollow T1',
        })
        expect(unfollow.getAttribute('aria-pressed')).toBe('true')
        act(() => unfollow.click())
    })

    test('a live stage match is announced at the top of the page', async () => {
        api = mockApi({
            '/esports/schedule': esportsSchedule({
                live: [
                    esportsEvent('live', 'inProgress', 'lck', [
                        esportsTeam('T1', 't1', 1),
                        esportsTeam('GEN', 'gen', 0),
                    ]),
                ],
            }),
            '/teams/t1': TEAM_DETAIL,
        })

        renderTeam()

        const banner = await screen.findByRole('link', { name: /On stage now/ })
        expect(banner.getAttribute('href')).toBe('/esports/match/live')
        expect(banner.textContent).toContain('1–0')
    })

    test('an unknown team is a 404 page', async () => {
        api = mockApi({
            '/teams/t1': () =>
                Response.json({ error: 'Team not found' }, { status: 404 }),
        })

        renderTeam()

        expect(
            await screen.findByRole('heading', { name: 'Page Not Found' })
        ).toBeDefined()
    })

    test('a server error is reported as a failure, not a missing team, and Try Again asks again', async () => {
        let calls = 0
        api = mockApi(
            {
                '/teams/t1': () => {
                    calls += 1
                    return unavailable()
                },
            },
            { offline: true }
        )

        renderTeam()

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
