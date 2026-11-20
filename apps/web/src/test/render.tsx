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
    return mockApi(answers).restore
}

export interface ApiRequest {
    method: string
    path: string
    query: URLSearchParams
    body: unknown
}

// Stands in for the API behind the client: each key is `METHOD /path` or just `/path` (any
// method), matched against the end of the request path, the longest key winning. An answer is
// the body to send, a Response, or a function of the ApiRequest returning either. Unlisted requests get the proxy's 503. Every request is recorded,
// so a test can assert what the screen sent.
export function mockApi(answers: Record<string, unknown> = {}) {
    const realFetch = globalThis.fetch
    const requests: ApiRequest[] = []
    const keys = Object.keys(answers).sort((a, b) => b.length - a.length)

    // The client always calls fetch with a URL string.
    function respond(input: string, init?: RequestInit): Response {
        const url = new URL(input)
        const method = (init?.method ?? 'GET').toUpperCase()
        const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body
        const request: ApiRequest = { method, path: url.pathname, query: url.searchParams, body }
        requests.push(request)

        const key = keys.find((candidate) => {
            const [keyMethod, keyPath] = candidate.includes(' ') ? candidate.split(' ', 2) : [undefined, candidate]
            return (keyMethod === undefined || keyMethod === method) && keyPath !== undefined && url.pathname.endsWith(keyPath)
        })
        if (key === undefined) return Response.json({ error: 'Service unavailable' }, { status: 503 })

        const answer = answers[key]
        const result = typeof answer === 'function' ? (answer as (request: ApiRequest) => unknown)(request) : answer
        return result instanceof Response ? result : Response.json(result)
    }

    // The executor turns a throw (a body that is not JSON) into a rejected fetch, as fetch would.
    globalThis.fetch = ((input: string, init?: RequestInit) =>
        new Promise<Response>((resolve) => resolve(respond(input, init)))) as unknown as typeof fetch

    return {
        requests,
        restore: () => {
            globalThis.fetch = realFetch
        },
    }
}
