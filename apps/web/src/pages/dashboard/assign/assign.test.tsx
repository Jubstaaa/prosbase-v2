import {
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { type ApiRequest, mockApi, renderRoute } from '@/test/render.tsx'

import { DashboardAssignPage } from './assign.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const FAKER = {
    id: 7,
    photo: null,
    rosterName: 'Faker',
    slug: 'faker',
    team: { name: 'T1' },
}

const SUMMONERS = [
    {
        gameName: 'Hide on bush',
        id: 'puuid-1',
        leaguePoints: 1200,
        player: FAKER,
        puuid: 'puuid-1',
        rank: 'CHALLENGER',
        region: 'KR',
        tagLine: 'KR1',
    },
    {
        gameName: 'Smurf',
        id: 'puuid-2',
        leaguePoints: null,
        player: null,
        puuid: 'puuid-2',
        rank: null,
        region: 'EUW',
        tagLine: 'EUW',
    },
]

function row(name: string) {
    const label = screen.getByText(name)
    const element = label.closest('div.grid')
    if (!(element instanceof HTMLElement))
        throw new TypeError(`No row for ${name}`)
    return element
}

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({
        '/api/versions.json': ['15.1.1'],
        'GET /admin/summoners': summonerPage,
        ...answers,
    })
    restoreFetch = api.restore
    const view = renderRoute(<DashboardAssignPage />)
    return { ...view, requests: api.requests }
}

function summonerPage(request: ApiRequest) {
    const unassigned = request.query.get('unassigned') === 'true'
    const data = unassigned
        ? SUMMONERS.filter(summoner => !summoner.player)
        : SUMMONERS
    return {
        data,
        meta: {
            hasNextPage: false,
            hasPrevPage: false,
            limit: 20,
            page: 1,
            total: data.length,
            totalPages: 1,
        },
    }
}

function summonerRequests(requests: ApiRequest[]) {
    return requests.filter(
        request =>
            request.method === 'GET' &&
            request.path.endsWith('/admin/summoners')
    )
}

describe('DashboardAssignPage', () => {
    test('lists the summoners with their player and rank', async () => {
        setup()

        await screen.findByText('Hide on bush')
        expect(screen.getByText('2 summoners')).toBeTruthy()
        expect(within(row('Hide on bush')).getByText('Faker')).toBeTruthy()
        expect(within(row('Smurf')).getByText('Unranked')).toBeTruthy()
        expect(
            within(row('Smurf')).getByRole('button', { name: 'Assign' })
        ).toBeTruthy()
        expect(
            within(row('Hide on bush')).getByRole('button', {
                name: 'Reassign',
            })
        ).toBeTruthy()
    })

    test('the search box and the unassigned toggle become query parameters', async () => {
        const { requests } = setup()
        await screen.findByText('Hide on bush')

        fireEvent.click(screen.getByRole('button', { name: 'Unassigned only' }))
        await screen.findByText('1 summoners')
        expect(summonerRequests(requests).at(-1)?.query.get('unassigned')).toBe(
            'true'
        )

        fireEvent.change(
            screen.getByRole('searchbox', { name: 'Search summoners' }),
            { target: { value: ' smurf ' } }
        )
        await waitFor(
            () =>
                expect(
                    summonerRequests(requests).at(-1)?.query.get('search')
                ).toBe('smurf'),
            { timeout: 2000 }
        )
        const last = summonerRequests(requests).at(-1)
        expect(last?.query.get('page')).toBe('1')
        expect(last?.query.get('unassigned')).toBe('true')
    })

    test('the export link carries the current filters', async () => {
        const { queryClient } = setup()
        await screen.findByText('Hide on bush')

        fireEvent.click(screen.getByRole('button', { name: 'Unassigned only' }))

        await waitFor(() => expect(queryClient.isFetching()).toBe(0))

        const href =
            screen.getByRole('link', { name: 'Excel' }).getAttribute('href') ??
            ''
        expect(href).toContain('/admin/export/summoners?')
        expect(new URL(href).searchParams.get('unassigned')).toBe('true')
    })

    test('says the list failed to load instead of showing it empty', async () => {
        setup({
            'GET /admin/summoners': Response.json(
                { error: 'Database is down' },
                { status: 500 }
            ),
        })

        await screen.findByText('Database is down')
        expect(screen.getByText('0 summoners')).toBeTruthy()
    })

    test('unassigning sends a null player and refreshes the list', async () => {
        const { requests } = setup({
            'PATCH /admin/summoners/puuid-1': { success: true },
        })
        await screen.findByText('Hide on bush')
        const before = summonerRequests(requests).length

        fireEvent.click(
            within(row('Hide on bush')).getByRole('button', {
                name: 'Unassign',
            })
        )

        await waitFor(() =>
            expect(requests.some(request => request.method === 'PATCH')).toBe(
                true
            )
        )
        expect(
            requests.find(request => request.method === 'PATCH')
        ).toMatchObject({
            body: { playerId: null },
            path: '/api/admin/summoners/puuid-1',
        })
        await waitFor(() =>
            expect(summonerRequests(requests).length).toBeGreaterThan(before)
        )
    })

    test('a failed unassign is shown on the page', async () => {
        setup({
            'PATCH /admin/summoners/puuid-1': Response.json(
                { error: 'Summoner is locked' },
                { status: 409 }
            ),
        })
        await screen.findByText('Hide on bush')

        fireEvent.click(
            within(row('Hide on bush')).getByRole('button', {
                name: 'Unassign',
            })
        )

        await screen.findByText('Summoner is locked')
    })

    test('delete asks first and sends nothing when cancelled', async () => {
        const { requests } = setup({
            'DELETE /admin/summoners/puuid-2': { success: true },
        })
        await screen.findByText('Smurf')

        fireEvent.click(
            within(row('Smurf')).getByRole('button', { name: 'Delete' })
        )
        const dialog = await screen.findByRole('alertdialog')
        expect(
            within(dialog).getByText('Delete Smurf#EUW from database?')
        ).toBeTruthy()

        fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
        await waitFor(() =>
            expect(screen.queryByRole('alertdialog') === null).toBe(true)
        )
        expect(requests.some(request => request.method === 'DELETE')).toBe(
            false
        )
    })

    test('a confirmed delete removes the summoner and refreshes the list', async () => {
        const { requests } = setup({
            'DELETE /admin/summoners/puuid-2': { success: true },
        })
        await screen.findByText('Smurf')
        const before = summonerRequests(requests).length

        fireEvent.click(
            within(row('Smurf')).getByRole('button', { name: 'Delete' })
        )
        fireEvent.click(
            within(await screen.findByRole('alertdialog')).getByRole('button', {
                name: 'Delete',
            })
        )

        await waitFor(() =>
            expect(requests.some(request => request.method === 'DELETE')).toBe(
                true
            )
        )
        expect(
            requests.find(request => request.method === 'DELETE')?.path
        ).toEndWith('/admin/summoners/puuid-2')
        await waitFor(() =>
            expect(summonerRequests(requests).length).toBeGreaterThan(before)
        )
    })

    test('assigning picks a player from the search and sends their id', async () => {
        const { requests } = setup({
            'GET /admin/players': [FAKER],
            'PATCH /admin/summoners/puuid-2': { success: true },
        })
        await screen.findByText('Smurf')

        fireEvent.click(
            within(row('Smurf')).getByRole('button', { name: 'Assign' })
        )
        const dialog = await screen.findByRole('dialog', {
            name: 'Assign Player to Smurf#EUW',
        })

        fireEvent.click(
            within(dialog).getByRole('button', { name: /Search player/ })
        )
        const search = await screen.findByRole('searchbox', {
            name: 'Search player...',
        })
        fireEvent.change(search, { target: { value: 'fa' } })
        const option = await screen.findByRole(
            'option',
            { name: /Faker/ },
            { timeout: 2000 }
        )
        expect(
            requests
                .find(request => request.path.endsWith('/admin/players'))
                ?.query.get('search')
        ).toBe('fa')

        fireEvent.click(option)

        await waitFor(() =>
            expect(requests.some(request => request.method === 'PATCH')).toBe(
                true
            )
        )
        expect(
            requests.find(request => request.method === 'PATCH')
        ).toMatchObject({
            body: { playerId: 7 },
            path: '/api/admin/summoners/puuid-2',
        })
        await waitFor(() =>
            expect(
                screen.queryByRole('dialog', { name: /Assign Player/ }) === null
            ).toBe(true)
        )
    })

    test('adding a summoner fetches it from Riot first, then saves what was fetched', async () => {
        const fetched = {
            gameName: 'Faker',
            id: 'puuid-9',
            leaguePoints: 1500,
            losses: 200,
            profileIcon: 1,
            rank: 'CHALLENGER',
            region: 'KR',
            summonerLevel: 700,
            tagLine: 'KR1',
            wins: 300,
        }
        const { requests } = setup({
            'POST /admin/summoners': { success: true },
            'POST /admin/summoners/fetch': fetched,
        })
        await screen.findByText('Hide on bush')

        fireEvent.click(screen.getByRole('button', { name: 'Add Summoner' }))
        const dialog = await screen.findByRole('dialog', {
            name: 'Add Summoner',
        })
        const fetchButton = within(dialog).getByRole('button', {
            name: 'Fetch from Riot',
        })
        expect(
            fetchButton.hasAttribute('disabled') ||
                fetchButton.getAttribute('aria-disabled') === 'true'
        ).toBe(true)

        fireEvent.change(within(dialog).getByPlaceholderText('Hide on bush'), {
            target: { value: 'Faker' },
        })
        fireEvent.change(within(dialog).getByPlaceholderText('KR1'), {
            target: { value: 'KR1' },
        })
        fireEvent.click(
            within(dialog).getByRole('button', { name: /Select region/ })
        )
        fireEvent.click(await screen.findByRole('option', { name: /^KR/ }))
        await waitFor(() =>
            expect(
                within(dialog)
                    .getByRole('button', { name: 'Fetch from Riot' })
                    .hasAttribute('disabled')
            ).toBe(false)
        )

        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Fetch from Riot' })
        )
        await within(dialog).findByText('Level 700', { exact: false })
        expect(
            requests.find(request =>
                request.path.endsWith('/admin/summoners/fetch')
            )?.body
        ).toEqual({
            gameName: 'Faker',
            region: 'KR',
            tagLine: 'KR1',
        })

        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Save to Database' })
        )

        await screen.findByText('Summoner "Faker#KR1" added successfully!')
        expect(
            requests.find(
                request =>
                    request.method === 'POST' &&
                    request.path.endsWith('/admin/summoners')
            )?.body
        ).toEqual(fetched)
    })

    test('a failed Riot lookup is shown in the dialog', async () => {
        setup({
            'POST /admin/summoners/fetch': Response.json(
                { error: 'Summoner not found' },
                { status: 404 }
            ),
        })
        await screen.findByText('Hide on bush')

        fireEvent.click(screen.getByRole('button', { name: 'Add Summoner' }))
        const dialog = await screen.findByRole('dialog', {
            name: 'Add Summoner',
        })
        fireEvent.change(within(dialog).getByPlaceholderText('Hide on bush'), {
            target: { value: 'Nobody' },
        })
        fireEvent.change(within(dialog).getByPlaceholderText('KR1'), {
            target: { value: 'NA1' },
        })
        fireEvent.click(
            within(dialog).getByRole('button', { name: /Select region/ })
        )
        fireEvent.click(await screen.findByRole('option', { name: /^NA/ }))
        await waitFor(() =>
            expect(
                within(dialog)
                    .getByRole('button', { name: 'Fetch from Riot' })
                    .hasAttribute('disabled')
            ).toBe(false)
        )

        fireEvent.click(
            within(dialog).getByRole('button', { name: 'Fetch from Riot' })
        )

        await within(dialog).findByText('Summoner not found')
    })
})
