import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { createQueryClient } from '@/lib/query-client.ts'
import { DashboardGuard } from './guard.tsx'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
    cleanup()
})

describe('DashboardGuard', () => {
    test('an expired session sends the admin to login and leaves no dashboard data in the cache', async () => {
        globalThis.fetch = (() => Promise.resolve(Response.json({ error: 'Unauthorized' }, { status: 401 }))) as unknown as typeof fetch
        const queryClient = createQueryClient()
        queryClient.setQueryData(['admin', 'summoners', { page: 2 }], { data: ['Hide on bush'] })
        queryClient.setQueryData(['admin', 'options', 'assign-player-select', ''], { data: ['Faker'] })
        queryClient.setQueryData(['players', 'detail', 'faker'], { slug: 'faker' })

        render(
            <QueryClientProvider client={queryClient}>
                <MemoryRouter initialEntries={['/dashboard/assign']}>
                    <Routes>
                        <Route element={<DashboardGuard />}>
                            <Route path="/dashboard/assign" element={<p>summoners page</p>} />
                        </Route>
                        <Route path="/dashboard/login" element={<p>login page</p>} />
                    </Routes>
                </MemoryRouter>
            </QueryClientProvider>,
        )
        await screen.findByText('login page')

        await waitFor(() => expect(queryClient.getQueryCache().findAll({ queryKey: ['admin'] })).toEqual([]))
        expect(queryClient.getQueryData(['players', 'detail', 'faker'])).toEqual({ slug: 'faker' })
    })
})
