import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter, Route, Routes } from 'react-router'

import { ADMIN_SESSION_QUERY_KEY } from '@/lib/query-client.ts'

import { DashboardLayout } from './layout.tsx'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
    cleanup()
})

describe('DashboardLayout', () => {
    test('logging out leaves no dashboard data in the cache', async () => {
        globalThis.fetch = (() =>
            Promise.resolve(
                Response.json({ success: true })
            )) as unknown as typeof fetch
        const queryClient = new QueryClient()
        queryClient.setQueryData(ADMIN_SESSION_QUERY_KEY, {
            authenticated: true,
        })
        queryClient.setQueryData(['admin', 'manual-players', { page: 1 }], {
            data: ['Faker'],
        })
        queryClient.setQueryData(
            ['admin', 'options', 'manual-player-summoners', ''],
            { data: ['Hide on bush'] }
        )
        queryClient.setQueryData(['players', 'detail', 'faker'], {
            slug: 'faker',
        })

        render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={['/dashboard']}>
                    <Routes>
                        <Route
                            element={<DashboardLayout />}
                            path="/dashboard"
                        />
                        <Route
                            element={<p>login page</p>}
                            path="/dashboard/login"
                        />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>
        )
        fireEvent.click(screen.getByRole('button', { name: 'Logout' }))
        await screen.findByText('login page')

        await waitFor(() =>
            expect(
                queryClient.getQueryCache().findAll({ queryKey: ['admin'] })
            ).toEqual([])
        )
        expect(
            queryClient.getQueryData(ADMIN_SESSION_QUERY_KEY)
        ).toBeUndefined()
        expect(
            queryClient.getQueryData(['players', 'detail', 'faker'])
        ).toEqual({ slug: 'faker' })
    })
})
