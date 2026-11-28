import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { mockApi } from '@/test/render.tsx'

import { createRoutes } from './app-routes.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

describe('route loaders', () => {
    test.each([
        ['/player/faker', ['players', 'detail', 'faker'], '/players/faker'],
        ['/teams/t1', ['teams', 'detail', 't1'], '/teams/t1'],
        ['/leagues/lck', ['leagues', 'detail', 'lck'], '/leagues/lck'],
        [
            '/esports/match/123',
            ['esports', 'match', '123'],
            '/esports/matches/123',
        ],
    ])(
        '%s starts its main query without rendering the page',
        (url, queryKey, path) => {
            api = mockApi({ [path]: { slug: 'x' } }, { offline: true })
            const queryClient = new QueryClient({
                defaultOptions: { queries: { retry: false } },
            })

            createMemoryRouter(createRoutes(queryClient), {
                initialEntries: [url],
            }).initialize()

            expect(queryClient.getQueryState(queryKey)).toBeDefined()
            expect(
                api.requests.some(request => request.path.endsWith(path))
            ).toBe(true)
        }
    )
})

describe('first load of a lazy page', () => {
    test('shows the site layout and its navigation while the page code downloads', () => {
        api = mockApi({}, { offline: true })
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        })
        const router = createMemoryRouter(createRoutes(queryClient), {
            initialEntries: ['/leaderboards'],
        })

        render(
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>
        )

        expect(
            screen.getAllByRole('link', { name: 'Leaderboards' }).length
        ).toBeGreaterThan(0)
    })
})
