import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient } from '@tanstack/react-query'
import { createMemoryRouter } from 'react-router'

import { mockApi } from '@/test/render.tsx'
import { createRoutes } from './app-routes.tsx'

let api = mockApi()
api.restore()

afterEach(() => api.restore())

// The router runs a route's loader while it downloads the page's code, so a loader that starts
// the page's main query has the data on its way before the page first renders.
describe('route loaders', () => {
    test.each([
        ['/player/faker', ['players', 'detail', 'faker'], '/players/faker'],
        ['/teams/t1', ['teams', 'detail', 't1'], '/teams/t1'],
        ['/leagues/lck', ['leagues', 'detail', 'lck'], '/leagues/lck'],
        ['/esports/match/123', ['esports', 'match', '123'], '/esports/matches/123'],
    ])('%s starts its main query without rendering the page', (url, queryKey, path) => {
        api = mockApi({ [path]: { slug: 'x' } }, { offline: true })
        const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

        createMemoryRouter(createRoutes(queryClient), { initialEntries: [url] }).initialize()

        expect(queryClient.getQueryState(queryKey)).toBeDefined()
        expect(api.requests.some((request) => request.path.endsWith(path))).toBe(true)
    })
})
