import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { mockApi, renderRoute, type ApiRequest } from '@/test/render.tsx'
import { DashboardPentakillsPage } from './pentakills.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const ROWS = [
    {
        summonerId: 'puuid-1',
        summonerGameName: 'Hide on bush',
        summonerTagLine: 'KR1',
        playerSlug: 'faker',
        playerRosterName: 'Faker',
        playerPhoto: null,
        championId: 103,
        kills: 21,
        deaths: 2,
        assists: 7,
        pentaKills: 2,
        createdAt: '2026-11-01T10:00:00.000Z',
    },
    {
        summonerId: 'puuid-2',
        summonerGameName: 'Random',
        summonerTagLine: 'EUW',
        playerSlug: null,
        playerRosterName: null,
        playerPhoto: null,
        championId: 999,
        kills: 15,
        deaths: 4,
        assists: 3,
        pentaKills: 1,
        createdAt: '2026-11-02T10:00:00.000Z',
    },
]

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({
        '/api/versions.json': ['15.1.1'],
        '/champion.json': { data: { Ahri: { id: 'Ahri', key: '103', name: 'Ahri', image: { full: 'Ahri.png' } } } },
        'GET /admin/pentakills': {
            data: ROWS,
            meta: { page: 1, limit: 20, total: 2, totalPages: 1, hasNextPage: false, hasPrevPage: false },
        },
        ...answers,
    })
    restoreFetch = api.restore
    renderRoute(<DashboardPentakillsPage />)
    return api.requests
}

function listLoads(requests: ApiRequest[]) {
    return requests.filter((request) => request.path.endsWith('/admin/pentakills'))
}

function row(name: string) {
    const element = screen.getByText(name).closest('div.flex.items-center')
    if (!(element instanceof HTMLElement)) throw new Error(`No row for ${name}`)
    return element
}

describe('DashboardPentakillsPage', () => {
    test('shows each pentakill with its player, champion and score', async () => {
        setup()

        await screen.findByText('Faker')
        expect(screen.getByText('2 matches with pentakills')).toBeTruthy()
        expect(screen.getByRole('link', { name: /Faker/ }).getAttribute('href')).toBe('/player/faker')
        await within(row('Faker')).findByText('Ahri')
        expect(screen.getByText('21/2/7')).toBeTruthy()
        expect(screen.getByText('2x')).toBeTruthy()
        expect(screen.getByText('No player assigned')).toBeTruthy()
        expect(screen.getByText('#999')).toBeTruthy()
    })

    test('searching asks for that summoner from page one', async () => {
        const requests = setup()
        await screen.findByText('Faker')

        fireEvent.change(screen.getByRole('searchbox', { name: 'Search pentakills by summoner' }), { target: { value: 'hide' } })

        await waitFor(() => expect(listLoads(requests).at(-1)?.query.get('search')).toBe('hide'), { timeout: 2000 })
        expect(listLoads(requests).at(-1)?.query.get('page')).toBe('1')
    })

    test('an empty result says so', async () => {
        setup({
            'GET /admin/pentakills': {
                data: [],
                meta: { page: 1, limit: 20, total: 0, totalPages: 1, hasNextPage: false, hasPrevPage: false },
            },
        })

        await screen.findByText('No pentakill matches found')
    })

    test('a failed load is reported instead of an empty list', async () => {
        setup({ 'GET /admin/pentakills': Response.json({ error: 'Database is down' }, { status: 500 }) })

        await screen.findByText('Database is down')
        expect(screen.queryByText('No pentakill matches found')).toBeNull()
    })

    test('Retry after a failed load asks the API again', async () => {
        let fail = true
        setup({
            'GET /admin/pentakills': () =>
                fail
                    ? Response.json({ error: 'Database is down' }, { status: 500 })
                    : { data: ROWS, meta: { page: 1, limit: 20, total: 2, totalPages: 1, hasNextPage: false, hasPrevPage: false } },
        })
        await screen.findByText('Database is down')

        fail = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

        await screen.findByText('Faker')
        expect(screen.queryByText('Database is down')).toBeNull()
    })
})
