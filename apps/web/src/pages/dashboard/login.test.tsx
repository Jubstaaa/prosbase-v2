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
import { mockApi } from '@/test/render.tsx'

import { DashboardLoginPage } from './login.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
    document.head.querySelector('meta[name="robots"]')?.remove()
})

function loginButton() {
    return screen.getByRole('button', { name: 'Login' })
}

function setup(answers: Parameters<typeof mockApi>[0]) {
    const api = mockApi(answers)
    restoreFetch = api.restore
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    const view = render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={['/dashboard/login']}>
                <Routes>
                    <Route
                        element={<DashboardLoginPage />}
                        path="/dashboard/login"
                    />
                    <Route element={<p>dashboard home</p>} path="/dashboard" />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>
    )
    return { ...view, queryClient, requests: api.requests }
}

describe('DashboardLoginPage', () => {
    test('keeps search engines out while it is open', () => {
        setup({ '/admin/me': { authenticated: false } })

        expect(
            document.head
                .querySelector('meta[name="robots"]')
                ?.getAttribute('content')
        ).toBe('noindex, nofollow, noarchive')
        cleanup()
        expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
    })

    test('a correct password signs in and opens the dashboard', async () => {
        const { queryClient, requests } = setup({
            '/admin/me': { authenticated: false },
            'POST /admin/login': { success: true },
        })

        expect(loginButton().hasAttribute('disabled')).toBe(true)
        fireEvent.change(screen.getByPlaceholderText('Enter admin password'), {
            target: { value: 'hunter2' },
        })
        fireEvent.click(loginButton())

        await screen.findByText('dashboard home')
        expect(
            requests.find(request => request.method === 'POST')?.body
        ).toEqual({ password: 'hunter2' })
        expect(queryClient.getQueryData(ADMIN_SESSION_QUERY_KEY)).toEqual({
            authenticated: true,
            codeRequired: false,
        })
    })

    test('a wrong password shows the reason and stays on the page', async () => {
        setup({
            '/admin/me': { authenticated: false },
            'POST /admin/login': Response.json(
                { error: 'Invalid password' },
                { status: 401 }
            ),
        })

        fireEvent.change(screen.getByPlaceholderText('Enter admin password'), {
            target: { value: 'nope' },
        })
        fireEvent.click(loginButton())

        expect((await screen.findByRole('alert')).textContent).toBe(
            'Invalid password'
        )
        expect(screen.queryByText('dashboard home')).toBeNull()
    })

    test('is its own main landmark with an h1 and a specific title', async () => {
        setup({ '/admin/me': { authenticated: false } })

        expect(screen.getByRole('main')).toBeTruthy()
        expect(
            screen.getByRole('heading', { level: 1, name: 'Admin Login' })
        ).toBeTruthy()
        await waitFor(() =>
            expect(document.title).toBe('Admin login · Prosbase')
        )
    })

    test('an unreachable API is reported as a connection error', async () => {
        setup({
            '/admin/me': { authenticated: false },
            'POST /admin/login': new Response('<html>Bad gateway</html>', {
                status: 502,
            }),
        })

        fireEvent.change(screen.getByPlaceholderText('Enter admin password'), {
            target: { value: 'hunter2' },
        })
        fireEvent.click(loginButton())

        await screen.findByText('Request failed with status 502')
    })

    test('when the session check fails, the code field is offered and sent only if filled in', async () => {
        const { requests } = setup({
            '/admin/me': () =>
                Response.json(
                    { error: 'Service unavailable' },
                    { status: 503 }
                ),
            'POST /admin/login': { success: true },
        })

        const code = await screen.findByPlaceholderText('6-digit code')
        fireEvent.change(screen.getByPlaceholderText('Enter admin password'), {
            target: { value: 'hunter2' },
        })
        expect(loginButton().hasAttribute('disabled')).toBe(false)
        fireEvent.change(code, { target: { value: '123456' } })
        fireEvent.click(loginButton())

        await screen.findByText('dashboard home')
        expect(
            requests.find(request => request.method === 'POST')?.body
        ).toEqual({ code: '123456', password: 'hunter2' })
    })

    test('when the server asks for a code, login waits for six digits and sends them', async () => {
        const { requests } = setup({
            '/admin/me': { authenticated: false, codeRequired: true },
            'POST /admin/login': { success: true },
        })

        const code = await screen.findByPlaceholderText('6-digit code')
        fireEvent.change(screen.getByPlaceholderText('Enter admin password'), {
            target: { value: 'hunter2' },
        })
        fireEvent.change(code, { target: { value: '12a34' } })
        expect((code as HTMLInputElement).value).toBe('1234')
        expect(loginButton().hasAttribute('disabled')).toBe(true)

        fireEvent.change(code, { target: { value: '123456' } })
        await waitFor(() =>
            expect(loginButton().hasAttribute('disabled')).toBe(false)
        )
        fireEvent.click(loginButton())

        await screen.findByText('dashboard home')
        expect(
            requests.find(request => request.method === 'POST')?.body
        ).toEqual({ code: '123456', password: 'hunter2' })
    })
})
