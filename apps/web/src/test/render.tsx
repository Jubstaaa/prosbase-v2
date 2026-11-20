import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom'

import { API_URL } from '@/lib/api.ts'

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
    return mockApi(answers, { offline: true }).restore
}

// The proxy's answer while the API is down, for a test that lists a request it means to fail.
export function unavailable() {
    return Response.json({ error: 'Service unavailable' }, { status: 503 })
}

export interface ApiRequest {
    method: string
    path: string
    query: URLSearchParams
    body: unknown
}

// The API's paths are matched whole, `:name` standing for one segment, so `/players` never
// answers `/admin/players`. Other hosts (Data Dragon) carry a version in the path, so their
// keys are matched against the end of it.
function matchesPath(input: string, url: URL, keyPath: string) {
    if (!input.startsWith(API_URL)) return url.pathname.endsWith(keyPath)

    const requested = input.slice(API_URL.length).split('?', 1)[0]!.split('/')
    const expected = keyPath.split('/')
    return requested.length === expected.length && expected.every((segment, i) => segment.startsWith(':') || segment === requested[i])
}

// Stands in for the API behind the client: each key is `METHOD /path` or just `/path` (any
// method), the longest matching key winning. An answer is the body to send, a Response, or a
// function of the ApiRequest returning either. Every request is recorded, so a test can assert
// what the screen sent.
//
// A request no key answers still gets the proxy's 503, so the screen behaves as it would, but
// restore() then fails the test: a forgotten or mistyped key must not pass as an outage. Tests
// that mean to simulate the API being down pass `offline: true`.
export function mockApi(answers: Record<string, unknown> = {}, { offline = false }: { offline?: boolean } = {}) {
    const realFetch = globalThis.fetch
    const requests: ApiRequest[] = []
    const unhandled: string[] = []
    const answerErrors: Error[] = []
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
            return (keyMethod === undefined || keyMethod === method) && keyPath !== undefined && matchesPath(input, url, keyPath)
        })
        if (key === undefined) {
            if (!offline) unhandled.push(`${method} ${url.pathname}`)
            return unavailable()
        }

        const answer = answers[key]
        let result: unknown
        try {
            result = typeof answer === 'function' ? (answer as (request: ApiRequest) => unknown)(request) : answer
        } catch (error) {
            // A throwing answer is a bug in the test; keep it for restore() instead of letting it
            // pass for a network failure the screen then reports.
            answerErrors.push(error instanceof Error ? error : new Error(String(error)))
            throw error
        }
        // A Response body can be read once; the same answer may serve several requests.
        return result instanceof Response ? result.clone() : Response.json(result)
    }

    // The executor turns a throw (a body that is not JSON) into a rejected fetch, as fetch would.
    globalThis.fetch = ((input: string, init?: RequestInit) =>
        new Promise<Response>((resolve) => resolve(respond(input, init)))) as unknown as typeof fetch

    return {
        requests,
        restore: () => {
            globalThis.fetch = realFetch
            const [answerError] = answerErrors.splice(0)
            if (answerError !== undefined) throw answerError
            const missed = unhandled.splice(0)
            if (missed.length > 0) throw new Error(`mockApi: no answer for ${[...new Set(missed)].join(', ')}`)
        },
    }
}
