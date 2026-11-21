import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'

import { mockApi, renderRoute, type ApiRequest } from '@/test/render.tsx'
import { DashboardProfileRequestsPage } from './profile-requests.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

const REQUESTS = [
    {
        id: 1,
        ghostName: 'Ghost#KR1',
        rosterName: 'Rookie',
        role: 'mid',
        discord: 'rookie#1',
        socialLinks: 'https://twitch.tv/rookie',
        note: 'Please add me',
        status: 'pending',
        createdAt: '2026-11-01T10:00:00.000Z',
    },
    {
        id: 2,
        ghostName: null,
        rosterName: 'Old',
        role: null,
        discord: null,
        socialLinks: null,
        note: null,
        status: 'done',
        createdAt: '2026-10-01T10:00:00.000Z',
    },
]

function requestPage(request: ApiRequest) {
    const status = request.query.get('status')
    const data = status ? REQUESTS.filter((entry) => entry.status === status) : REQUESTS
    return { data, meta: { page: 1, limit: 20, total: data.length, totalPages: 1, hasNextPage: false, hasPrevPage: false } }
}

function setup(answers: Parameters<typeof mockApi>[0] = {}) {
    const api = mockApi({ 'GET /admin/profile-requests': requestPage, ...answers })
    restoreFetch = api.restore
    renderRoute(<DashboardProfileRequestsPage />)
    return api.requests
}

function listLoads(requests: ApiRequest[]) {
    return requests.filter((request) => request.method === 'GET' && request.path.endsWith('/admin/profile-requests'))
}

function card(name: string) {
    const element = screen.getByText(name).closest('div.space-y-4')
    if (!(element instanceof HTMLElement)) throw new Error(`No card for ${name}`)
    return element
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
        expect(within(rookie).queryByRole('button', { name: 'Reopen' })).toBeNull()
    })

    test('clearing the status filter lists every request', async () => {
        const requests = setup()
        await screen.findByText('Rookie')

        fireEvent.click(screen.getByRole('button', { name: /Status$/ }))
        fireEvent.click(await screen.findByRole('option', { name: 'All statuses' }))

        await screen.findByText('Old')
        expect(listLoads(requests).at(-1)?.query.has('status')).toBe(false)
        expect(within(card('Old')).getByRole('button', { name: 'Reopen' })).toBeTruthy()
        expect(within(card('Old')).queryByRole('button', { name: 'Mark done' })).toBeNull()
    })

    test('marking a request done sends the new status and refreshes the list', async () => {
        const requests = setup({ 'PATCH /admin/profile-requests/1': { success: true } })
        await screen.findByText('Rookie')
        const loadsBefore = listLoads(requests).length

        fireEvent.click(within(card('Rookie')).getByRole('button', { name: 'Mark done' }))

        await waitFor(() => expect(requests.some((request) => request.method === 'PATCH')).toBe(true))
        expect(requests.find((request) => request.method === 'PATCH')).toMatchObject({
            path: '/api/admin/profile-requests/1',
            body: { status: 'done' },
        })
        await waitFor(() => expect(listLoads(requests).length).toBeGreaterThan(loadsBefore))
    })

    test('a failed status change is shown', async () => {
        setup({ 'PATCH /admin/profile-requests/1': Response.json({ error: 'Request not found' }, { status: 404 }) })
        await screen.findByText('Rookie')

        fireEvent.click(within(card('Rookie')).getByRole('button', { name: 'Reject' }))

        await screen.findByText('Request not found')
    })

    test('an empty list and a failed load read differently', async () => {
        setup({
            'GET /admin/profile-requests': {
                data: [],
                meta: { page: 1, limit: 20, total: 0, totalPages: 1, hasNextPage: false, hasPrevPage: false },
            },
        })
        await screen.findByText('No profile requests')
        cleanup()
        restoreFetch()

        setup({ 'GET /admin/profile-requests': Response.json({ error: 'Database is down' }, { status: 500 }) })
        await screen.findByText('Database is down')
        expect(screen.queryByText('No profile requests')).toBeNull()
    })
})
