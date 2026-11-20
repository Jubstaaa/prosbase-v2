import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

const noop = () => {}

// Renders a screen as the app would: its route params, the layout's outlet context and a
// query client that reports a failure at once instead of retrying.
export function renderRoute(element: ReactElement, { path = '/', url = path }: { path?: string; url?: string } = {}) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[url]}>
                <Routes>
                    <Route element={<Outlet context={{ openSearch: noop }} />}>
                        <Route path={path} element={element} />
                    </Route>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    )
    return { ...view, queryClient }
}

// Answers the listed API paths with their bodies; every other request fails the way the API
// does when it is down behind the proxy. Returns the function that restores fetch.
export function failRequestsExcept(answers: Record<string, unknown> = {}) {
    const realFetch = globalThis.fetch
    // The client always calls fetch with a URL string.
    globalThis.fetch = ((input: string) => {
        const { pathname } = new URL(input)
        const path = Object.keys(answers).find((answered) => pathname.endsWith(answered))
        if (path !== undefined) return Promise.resolve(Response.json(answers[path]))
        return Promise.resolve(Response.json({ error: 'Service unavailable' }, { status: 503 }))
    }) as unknown as typeof fetch
    return () => {
        globalThis.fetch = realFetch
    }
}
