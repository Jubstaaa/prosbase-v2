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

import { createQueryClient } from '@/lib/query-client.ts'

import { DashboardGuard } from './guard.tsx'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
    cleanup()
})

describe('DashboardGuard', () => {
    test('an expired session sends the admin to login and leaves no dashboard data in the cache', async () => {
        globalThis.fetch = (() =>
            Promise.resolve(
                Response.json({ error: 'Unauthorized' }, { status: 401 })
            )) as unknown as typeof fetch
        const queryClient = createQueryClient()
        queryClient.setQueryData(['admin', 'summoners', { page: 2 }], {
            data: ['Hide on bush'],
        })
        queryClient.setQueryData(
            ['admin', 'options', 'assign-player-select', ''],
            { data: ['Faker'] }
        )
        queryClient.setQueryData(['players', 'detail', 'faker'], {
            slug: 'faker',
        })

        render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={['/dashboard/assign']}>
                    <Routes>
                        <Route element={<DashboardGuard />}>
                            <Route
                                element={<p>summoners page</p>}
                                path="/dashboard/assign"
                            />
                        </Route>
                        <Route
                            element={<p>login page</p>}
                            path="/dashboard/login"
                        />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>
        )
        await screen.findByText('login page')

        await waitFor(() =>
            expect(
                queryClient.getQueryCache().findAll({ queryKey: ['admin'] })
            ).toEqual([])
        )
        expect(
            queryClient.getQueryData(['players', 'detail', 'faker'])
        ).toEqual({ slug: 'faker' })
    })

    test('a session check that fails for another reason offers to retry instead of signing the admin out', async () => {
        let fail = true
        globalThis.fetch = (() =>
            Promise.resolve(
                fail
                    ? Response.json(
                          { error: 'Service unavailable' },
                          { status: 503 }
                      )
                    : Response.json({ authenticated: true })
            )) as unknown as typeof fetch
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        })

        render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={['/dashboard/assign']}>
                    <Routes>
                        <Route element={<DashboardGuard />}>
                            <Route
                                element={<p>summoners page</p>}
                                path="/dashboard/assign"
                            />
                        </Route>
                        <Route
                            element={<p>login page</p>}
                            path="/dashboard/login"
                        />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>
        )

        expect(await screen.findByRole('alert')).toBeTruthy()
        expect(screen.queryByText('login page')).toBeNull()

        fail = false
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

        await screen.findByText('summoners page')
    })
})
