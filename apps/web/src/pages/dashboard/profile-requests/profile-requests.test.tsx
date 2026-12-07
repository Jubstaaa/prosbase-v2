import {
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { type ApiRequest, mockApi, renderRoute } from '@/test/render.tsx'

import { DashboardProfileRequestsPage } from './profile-requests.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const REQUESTS = [
    {
        createdAt: '2026-11-01T10:00:00.000Z',
        discord: 'rookie#1',
        ghostName: 'Ghost#KR1',
        id: 1,
        note: 'Please add me',
        role: 'mid',
        rosterName: 'Rookie',
        socialLinks: 'https://twitch.tv/rookie',
        status: 'pending',
    },
    {
        createdAt: '2026-10-01T10:00:00.000Z',
        discord: null,
        ghostName: null,
        id: 2,
        note: null,
        role: null,
        rosterName: 'Old',
        socialLinks: null,
        status: 'done',
    },
]

function card(name: string) {
    const element = screen.getByText(name).closest('div.space-y-4')
    if (!(element instanceof HTMLElement))
        throw new TypeError(`No card for ${name}`)
    return element
}

function listLoads(requests: ApiRequest[]) {
    return requests.filter(
        request =>
            request.method === 'GET' &&
            request.path.endsWith('/admin/profile-requests')
    )
}

function requestPage(request: ApiRequest) {
    const status = request.query.get('status')
    const data = status
        ? REQUESTS.filter(entry => entry.status === status)
        : REQUESTS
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

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({
        'GET /admin/profile-requests': requestPage,
        ...answers,
    })
    restoreFetch = api.restore
    renderRoute(<DashboardProfileRequestsPage />)
    return api.requests
}

describe('DashboardProfileRequestsPage', () => {
    test('opens on the pending requests with everything the submitter sent', async () => {
        const requests = setup()

        await screen.findByText('Rookie')
        expect(listLoads(requests)[0]?.query.get('status')).toBe('pending')
        expect(screen.getByText('1 requests')).toBeTruthy()
        const rookie = card('Rookie')
        expect(within(rookie).getByText('Ghost#KR1')).toBeTruthy()
        expect(within(rookie).getByText('rookie#1')).toBeTruthy()
        expect(within(rookie).getByText('Please add me')).toBeTruthy()
        expect(
            within(rookie).queryByRole('button', { name: 'Reopen' })
        ).toBeNull()
    })

    test('clearing the status filter lists every request', async () => {
        const requests = setup()
        await screen.findByText('Rookie')

        fireEvent.click(screen.getByRole('combobox', { name: 'Status' }))
        fireEvent.click(
            await screen.findByRole('option', { name: 'All statuses' })
        )

        await screen.findByText('Old')
        expect(listLoads(requests).at(-1)?.query.has('status')).toBe(false)
        expect(
            within(card('Old')).getByRole('button', { name: 'Reopen' })
        ).toBeTruthy()
        expect(
            within(card('Old')).queryByRole('button', { name: 'Mark done' })
        ).toBeNull()
    })

    test('marking a request done sends the new status and refreshes the list', async () => {
        const requests = setup({
            'PATCH /admin/profile-requests/1': { success: true },
        })
        await screen.findByText('Rookie')
        const loadsBefore = listLoads(requests).length

        fireEvent.click(
            within(card('Rookie')).getByRole('button', { name: 'Mark done' })
        )

        await waitFor(() =>
            expect(requests.some(request => request.method === 'PATCH')).toBe(
                true
            )
        )
        expect(
            requests.find(request => request.method === 'PATCH')
        ).toMatchObject({
            body: { status: 'done' },
            path: '/api/admin/profile-requests/1',
        })
        await waitFor(() =>
            expect(listLoads(requests).length).toBeGreaterThan(loadsBefore)
        )
    })

    test('a failed status change is shown', async () => {
        setup({
            'PATCH /admin/profile-requests/1': Response.json(
                { error: 'Request not found' },
                { status: 404 }
            ),
        })
        await screen.findByText('Rookie')

        fireEvent.click(
            within(card('Rookie')).getByRole('button', { name: 'Reject' })
        )

        await screen.findByText('Request not found')
    })

    test('an empty list and a failed load read differently', async () => {
        setup({
            'GET /admin/profile-requests': {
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
        await screen.findByText('No profile requests')
        cleanup()
        restoreFetch()

        setup({
            'GET /admin/profile-requests': Response.json(
                { error: 'Database is down' },
                { status: 500 }
            ),
        })
        await screen.findByText('Database is down')
        expect(screen.queryByText('No profile requests')).toBeNull()
    })
})
