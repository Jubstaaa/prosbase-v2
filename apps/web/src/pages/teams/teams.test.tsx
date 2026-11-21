import { afterEach, describe, expect, test } from 'bun:test'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { esportsEvent, esportsSchedule, esportsTeam } from '@/test/esports-schedule.ts'
import { mockApi, renderRoute, unavailable, type ApiRequest } from '@/test/render.tsx'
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
    return api.requests.filter((request) => request.path.endsWith('/teams')).map((request) => Object.fromEntries(request.query))
}

const T1 = { slug: 't1', name: 'T1', logo: null, leagues: [{ name: 'LCK' }] }
const FREE = { slug: 'free', name: 'Free Agents', logo: null, leagues: [] }

describe('TeamsPage', () => {
    function renderTeams() {
        return renderRoute(
            <InViewport>
                <TeamsPage />
            </InViewport>,
            { path: '/teams' },
        )
    }

    test('lists teams with their league, linking to each team', async () => {
        api = mockApi({ '/teams': { data: [T1, FREE], meta: { page: 1, hasNextPage: false } } })

        renderTeams()

        const t1 = await screen.findByRole('link', { name: /T1/ })
        expect(t1.getAttribute('href')).toBe('/teams/t1')
        expect(t1.textContent).toContain('LCK')
        expect(screen.getByRole('link', { name: /Free Agents/ }).textContent).toContain('No League')
        expect(teamsRequests()).toEqual([{ page: '1', limit: '50' }])
    })

    test('a league picked from the filter narrows the list to that league', async () => {
        api = mockApi({
            '/teams': { data: [T1], meta: { page: 1, hasNextPage: false } },
            '/leagues': { data: [{ slug: 'lck', name: 'LoL Champions Korea', shortName: 'LCK' }], meta: { page: 1, hasNextPage: false } },
        })
        renderTeams()
        await screen.findByRole('link', { name: /T1/ })

        fireEvent.click(screen.getByRole('button', { name: /League/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'LCK' }))

        await waitFor(() => expect(teamsRequests().at(-1)).toEqual({ page: '1', limit: '50', league: 'lck' }))
    })

    test('search is sent once typing pauses', async () => {
        api = mockApi({ '/teams': { data: [T1], meta: { page: 1, hasNextPage: false } } })
        renderTeams()
        await screen.findByRole('link', { name: /T1/ })

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search teams' }), { target: { value: 't' } })
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search teams' }), { target: { value: 't1' } })

        await waitFor(() => expect(teamsRequests()).toHaveLength(2), { timeout: 2000 })
        expect(teamsRequests()[1]).toEqual({ page: '1', limit: '50', search: 't1' })
    })

    test('load more fetches the next page', async () => {
        api = mockApi({
            '/teams': (request: ApiRequest) =>
                request.query.get('page') === '2'
                    ? { data: [FREE], meta: { page: 2, hasNextPage: false } }
                    : { data: [T1], meta: { page: 1, hasNextPage: true } },
        })
        renderTeams()

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))

        expect(await screen.findByRole('link', { name: /Free Agents/ })).toBeTruthy()
        expect(screen.queryByRole('button', { name: 'Load More' })).toBeNull()
    })

    test('a failed next page keeps the loaded teams and retries just that page', async () => {
        let failNext = true
        api = mockApi({
            '/teams': (request: ApiRequest) => {
                if (request.query.get('page') !== '2') return { data: [T1], meta: { page: 1, hasNextPage: true } }
                return failNext ? unavailable() : { data: [FREE], meta: { page: 2, hasNextPage: false } }
            },
        })
        renderTeams()

        fireEvent.click(await screen.findByRole('button', { name: 'Load More' }))
        expect((await screen.findByRole('alert')).textContent).toContain('Could not load more')
        expect(screen.getByRole('link', { name: /T1/ })).toBeTruthy()

        failNext = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
        expect(await screen.findByRole('link', { name: /Free Agents/ })).toBeTruthy()
    })

    test('says when there are no teams, and reports a failed load as an error', async () => {
        api = mockApi({ '/teams': { data: [], meta: { page: 1, hasNextPage: false } } })
        renderTeams()
        expect(await screen.findByText('No teams found')).toBeTruthy()
        cleanup()
        api.restore()

        api = mockApi({}, { offline: true })
        renderTeams()
        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
    })
})

const player = (id: number, rosterName: string, role: string | null, summoner: object | null = null) => ({
    id,
    slug: rosterName.toLowerCase(),
    rosterName,
    role,
    photo: null,
    nationalities: ['KR'],
    summoner,
})

const TEAM_DETAIL = {
    slug: 't1',
    name: 'T1',
    shortName: 'T1',
    logo: null,
    leagues: [{ id: 1, slug: 'lck', name: 'LoL Champions Korea', shortName: 'LCK' }],
    socialLinks: [{ platform: 'TWITTER', link: 'https://x.com/T1LoL' }],
    players: [
        player(1, 'Keria', 'SUPPORT'),
        player(2, 'Faker', 'mid', { rank: 'CHALLENGER', leaguePoints: 1500, wins: 100, losses: 50, region: 'KR' }),
        player(3, 'kkOma', 'COACH'),
        player(4, 'Doran', 'TOP'),
    ],
}

describe('TeamDetailPage', () => {
    function renderTeam() {
        return renderRoute(<TeamDetailPage />, { path: '/teams/:slug', url: '/teams/t1' })
    }

    function section(title: string) {
        const heading = screen.getByRole('heading', { name: title })
        const element = heading.parentElement
        if (!element) throw new Error(`No section around ${title}`)
        return element
    }

    test('shows the roster in lane order with staff apart, its leagues and its links', async () => {
        api = mockApi({ '/teams/t1': TEAM_DETAIL, '/esports/schedule': esportsSchedule({}) })

        renderTeam()

        await screen.findByRole('heading', { name: 'Players' })
        const roster = within(section('Players'))
            .getAllByRole('link')
            .map((link) => link.textContent)
        expect(roster).toEqual(['Doran', 'Faker', 'Keria'])
        expect(within(section('Staff & Other Roles')).getByRole('link').textContent).toBe('kkOma')
        expect(within(section('Players')).getAllByText('1500 LP').length).toBeGreaterThan(0)
        expect(screen.getAllByRole('link', { name: /LoL Champions Korea|LCK/ })[0]?.getAttribute('href')).toBe('/leagues/lck')
        expect(screen.getByRole('link', { name: 'Twitter' }).getAttribute('href')).toBe('https://x.com/T1LoL')
        expect(screen.queryByRole('heading', { name: 'Esports Matches' })).toBeNull()
    })

    test("lists the team's next and last stage matches and lets the visitor follow the team", async () => {
        api = mockApi({
            '/teams/t1': TEAM_DETAIL,
            '/esports/schedule': esportsSchedule({
                upcoming: [esportsEvent('next', 'unstarted', 'lck', [esportsTeam('T1', 't1'), esportsTeam('GEN', 'gen')])],
                recent: [
                    esportsEvent('other', 'completed', 'lck', [esportsTeam('HLE', 'hle'), esportsTeam('DK', 'dk')]),
                    esportsEvent('last', 'completed', 'lck', [esportsTeam('T1', 't1', 2), esportsTeam('KT', 'kt', 1)]),
                ],
            }),
        })
        renderTeam()

        await screen.findByRole('heading', { name: 'Esports Matches' })
        const matches = section('Esports Matches').parentElement ?? document.body
        expect(
            within(matches)
                .getAllByRole('link')
                .map((link) => link.getAttribute('href')),
        ).toEqual(['/esports/match/next', '/esports/match/last'])

        const follow = within(matches).getByRole('button', { name: 'Follow T1' })
        act(() => follow.click())
        const unfollow = within(matches).getByRole('button', { name: 'Unfollow T1' })
        expect(unfollow.getAttribute('aria-pressed')).toBe('true')
        act(() => unfollow.click())
    })

    test('a live stage match is announced at the top of the page', async () => {
        api = mockApi({
            '/teams/t1': TEAM_DETAIL,
            '/esports/schedule': esportsSchedule({
                live: [esportsEvent('live', 'inProgress', 'lck', [esportsTeam('T1', 't1', 1), esportsTeam('GEN', 'gen', 0)])],
            }),
        })

        renderTeam()

        const banner = await screen.findByRole('link', { name: /On stage now/ })
        expect(banner.getAttribute('href')).toBe('/esports/match/live')
        expect(banner.textContent).toContain('1–0')
    })

    test('an unknown team is a 404 page', async () => {
        api = mockApi({ '/teams/t1': () => Response.json({ error: 'Team not found' }, { status: 404 }) })

        renderTeam()

        expect(await screen.findByRole('heading', { name: 'Page Not Found' })).toBeDefined()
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
            { offline: true },
        )

        renderTeam()

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByRole('heading', { name: 'Page Not Found' })).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
        await waitFor(() => expect(calls).toBe(2))
    })
})
