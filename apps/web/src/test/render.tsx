import type { RenderOptions } from '@testing-library/react'
import type { ReactElement } from 'react'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router'

import { TooltipProvider } from '@/components/ui/tooltip.tsx'
import { API_URL } from '@/lib/api-core.ts'
import { ddragonQueries, FALLBACK_DDRAGON_VERSION } from '@/lib/lol/ddragon.ts'

const noop = () => {}

export interface ApiRequest {
    body: unknown
    method: string
    path: string
    query: URLSearchParams
}

export function createTestQueryClient(): QueryClient {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    queryClient.setQueryData(
        ddragonQueries.version().queryKey,
        FALLBACK_DDRAGON_VERSION
    )
    return queryClient
}

export function failRequestsExcept(answers: Record<string, unknown> = {}) {
    return mockApi(answers, { offline: true }).restore
}

export function mockApi(
    answers: Record<string, unknown> = {},
    { offline = false }: { offline?: boolean } = {}
) {
    const realFetch = globalThis.fetch
    const requests: ApiRequest[] = []
    const unhandled: string[] = []
    const answerErrors: Error[] = []
    const keys = Object.keys(answers).sort((a, b) => b.length - a.length)

    function respond(input: string, init?: RequestInit): Response {
        const url = new URL(input)
        const method = (init?.method ?? 'GET').toUpperCase()
        const body =
            typeof init?.body === 'string'
                ? (JSON.parse(init.body) as unknown)
                : init?.body
        const request: ApiRequest = {
            body,
            method,
            path: url.pathname,
            query: url.searchParams,
        }
        requests.push(request)

        const key = keys.find(candidate => {
            const [keyMethod, keyPath]: (string | undefined)[] =
                candidate.includes(' ')
                    ? candidate.split(' ', 2)
                    : [undefined, candidate]
            return (
                (keyMethod === undefined || keyMethod === method) &&
                keyPath !== undefined &&
                matchesPath(input, url, keyPath)
            )
        })
        if (key === undefined) {
            if (!offline) unhandled.push(`${method} ${url.pathname}`)
            return unavailable()
        }

        const answer = answers[key]
        let result: unknown
        try {
            result =
                typeof answer === 'function'
                    ? (answer as (request: ApiRequest) => unknown)(request)
                    : answer
        } catch (error) {
            answerErrors.push(
                error instanceof Error ? error : new Error(String(error))
            )
            throw error
        }

        return result instanceof Response
            ? result.clone()
            : Response.json(result)
    }

    globalThis.fetch = ((input: string, init?: RequestInit) =>
        new Promise<Response>(resolve => {
            resolve(respond(input, init))
        })) as unknown as typeof fetch

    return {
        requests,
        restore: () => {
            globalThis.fetch = realFetch
            const [answerError] = answerErrors.splice(0)
            if (answerError !== undefined) throw answerError
            const missed = unhandled.splice(0)
            if (missed.length > 0)
                throw new Error(
                    `mockApi: no answer for ${[...new Set(missed)].join(', ')}`
                )
        },
    }
}

export function renderComponent(ui: ReactElement, options?: RenderOptions) {
    return render(ui, { wrapper: TooltipProvider, ...options })
}

export function renderRoute(
    element: ReactElement,
    { path = '/', url = path }: { path?: string; url?: string } = {}
) {
    const queryClient = createTestQueryClient()
    const view = render(
        <QueryClientProvider client={queryClient}>
            <TooltipProvider>
                <MemoryRouter initialEntries={[url]}>
                    <Routes>
                        <Route
                            element={<Outlet context={{ openSearch: noop }} />}>
                            <Route element={element} path={path} />
                        </Route>
                    </Routes>
                </MemoryRouter>
            </TooltipProvider>
        </QueryClientProvider>
    )
    return { ...view, queryClient }
}

export function unavailable() {
    return Response.json({ error: 'Service unavailable' }, { status: 503 })
}

function matchesPath(input: string, url: URL, keyPath: string) {
    if (!input.startsWith(API_URL)) return url.pathname.endsWith(keyPath)

    const requested =
        input.slice(API_URL.length).split('?', 1)[0]?.split('/') ?? []
    const expected = keyPath.split('/')
    return (
        requested.length === expected.length &&
        expected.every(
            (segment, i) => segment.startsWith(':') || segment === requested[i]
        )
    )
}
