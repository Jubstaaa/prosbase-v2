import {
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { type ApiRequest, mockApi, renderRoute } from '@/test/render.tsx'

import { DashboardPentakillsPage } from './pentakills.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const ROWS = [
    {
        assists: 7,
        championId: 103,
        createdAt: '2026-11-01T10:00:00.000Z',
        deaths: 2,
        kills: 21,
        pentaKills: 2,
        playerPhoto: null,
        playerRosterName: 'Faker',
        playerSlug: 'faker',
        summonerGameName: 'Hide on bush',
        summonerId: 'puuid-1',
        summonerTagLine: 'KR1',
    },
    {
        assists: 3,
        championId: 999,
        createdAt: '2026-11-02T10:00:00.000Z',
        deaths: 4,
        kills: 15,
        pentaKills: 1,
        playerPhoto: null,
        playerRosterName: null,
        playerSlug: null,
        summonerGameName: 'Random',
        summonerId: 'puuid-2',
        summonerTagLine: 'EUW',
    },
]

function listLoads(requests: ApiRequest[]) {
    return requests.filter(request =>
        request.path.endsWith('/admin/pentakills')
    )
}

function row(name: string) {
    const element = screen.getByText(name).closest('div.flex.items-center')
    if (!(element instanceof HTMLElement))
        throw new TypeError(`No row for ${name}`)
    return element
}

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({
        '/api/versions.json': ['15.1.1'],
        '/champion.json': {
            data: {
                Ahri: {
                    id: 'Ahri',
                    image: { full: 'Ahri.png' },
                    key: '103',
                    name: 'Ahri',
                },
            },
        },
        'GET /admin/pentakills': {
            data: ROWS,
            meta: {
                hasNextPage: false,
                hasPrevPage: false,
                limit: 20,
                page: 1,
                total: 2,
                totalPages: 1,
            },
        },
        ...answers,
    })
    restoreFetch = api.restore
    renderRoute(<DashboardPentakillsPage />)
    return api.requests
}

describe('DashboardPentakillsPage', () => {
    test('shows each pentakill with its player, champion and score', async () => {
        setup()

        await screen.findByText('Faker')
        expect(screen.getByText('2 matches with pentakills')).toBeTruthy()
        expect(
            screen.getByRole('link', { name: /Faker/ }).getAttribute('href')
        ).toBe('/player/faker')
        await within(row('Faker')).findByText('Ahri')
        expect(screen.getByText('21/2/7')).toBeTruthy()
        expect(screen.getByText('2x')).toBeTruthy()
        expect(screen.getByText('No player assigned')).toBeTruthy()
        expect(screen.getByText('#999')).toBeTruthy()
    })

    test('searching asks for that summoner from page one', async () => {
        const requests = setup()
        await screen.findByText('Faker')

        fireEvent.change(
            screen.getByRole('searchbox', {
                name: 'Search pentakills by summoner',
            }),
            { target: { value: 'hide' } }
        )

        await waitFor(
            () =>
                expect(listLoads(requests).at(-1)?.query.get('search')).toBe(
                    'hide'
                ),
            { timeout: 2000 }
        )
        expect(listLoads(requests).at(-1)?.query.get('page')).toBe('1')
    })

    test('an empty result says so', async () => {
        setup({
            'GET /admin/pentakills': {
                data: [],
                meta: {
                    hasNextPage: false,
                    hasPrevPage: false,
                    limit: 20,
                    page: 1,
                    total: 0,
                    totalPages: 1,
                },
            },
        })

        await screen.findByText('No pentakill matches found')
    })

    test('a failed load is reported instead of an empty list', async () => {
        setup({
            'GET /admin/pentakills': Response.json(
                { error: 'Database is down' },
                { status: 500 }
            ),
        })

        await screen.findByText('Database is down')
        expect(screen.queryByText('No pentakill matches found')).toBeNull()
    })

    test('Retry after a failed load asks the API again', async () => {
        let fail = true
        setup({
            'GET /admin/pentakills': () =>
                fail
                    ? Response.json(
                          { error: 'Database is down' },
                          { status: 500 }
                      )
                    : {
                          data: ROWS,
                          meta: {
                              hasNextPage: false,
                              hasPrevPage: false,
                              limit: 20,
                              page: 1,
                              total: 2,
                              totalPages: 1,
                          },
                      },
        })
        await screen.findByText('Database is down')

        fail = false
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

        await screen.findByText('Faker')
        expect(screen.queryByText('Database is down')).toBeNull()
    })
})
