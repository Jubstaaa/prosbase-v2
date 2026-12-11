import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
    act,
    cleanup,
    fireEvent,
    screen,
    waitFor,
    within,
} from '@testing-library/react'
import {
    createMemoryRouter,
    Link,
    MemoryRouter,
    Route,
    Routes,
    useOutletContext,
} from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, describe, expect, test, vi } from 'vitest'

import * as analytics from '@/lib/analytics.ts'
import { mockApi, renderComponent, unavailable } from '@/test/render.tsx'

import type { LayoutOutletContext } from './layout.types.ts'

import { Layout } from './layout.tsx'
import { RouteError } from './route-error.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
    for (const element of document.head.querySelectorAll(
        'title, meta, link[rel="canonical"]'
    ))
        element.remove()
})

function Page({ name }: { name: string }) {
    const { openSearch } = useOutletContext<LayoutOutletContext>()
    return (
        <div>
            <p>{name} page</p>
            <button onClick={openSearch} type="button">
                Search from the page
            </button>
            <Link to="/streams">to streams</Link>
        </div>
    )
}

function renderLayout(url = '/pros') {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    })
    return renderComponent(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[url]}>
                <Routes>
                    <Route element={<Layout />}>
                        <Route element={<Page name="pros" />} path="/pros" />
                        <Route
                            element={<Page name="streams" />}
                            path="/streams"
                        />
                    </Route>
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>
    )
}

const META = {
    canonical: 'https://prosbase.com/pros',
    description: 'Every pro player',
    noindex: true,
    ogImage: 'https://prosbase.com/og.png',
    ogType: 'website',
    title: 'Pros | Prosbase',
}

describe('Layout', () => {
    test('puts the page inside the site navigation and footer', () => {
        api = mockApi({}, { offline: true })

        renderLayout()

        expect(screen.getByText('pros page')).toBeTruthy()
        expect(
            screen.getAllByRole('link', { name: /Leaderboards/ }).length
        ).toBeGreaterThan(0)
        expect(
            screen
                .getByRole('link', { name: 'Privacy Policy' })
                .getAttribute('href')
        ).toBe('/privacy-policy')
        expect(
            screen
                .getByRole('link', { name: 'contact@prosbase.com' })
                .getAttribute('href')
        ).toBe('mailto:contact@prosbase.com')
        expect(
            screen.getByText(
                new RegExp(`Copyright © 2024–${new Date().getFullYear()}`)
            )
        ).toBeTruthy()
    })

    test('only the page is the main landmark; the menu is navigation and the footer is contentinfo', () => {
        api = mockApi({}, { offline: true })

        renderLayout()

        const main = screen.getByRole('main')
        expect(within(main).getByText('pros page')).toBeTruthy()
        expect(
            within(main).queryByRole('link', { name: /Leaderboards/ })
        ).toBeNull()
        expect(
            within(screen.getByRole('navigation', { name: 'Main' })).getByRole(
                'link',
                { name: /Leaderboards/ }
            )
        ).toBeTruthy()
        expect(
            within(screen.getByRole('contentinfo')).getByRole('link', {
                name: 'Privacy Policy',
            })
        ).toBeTruthy()
    })

    test('the first tab stop skips the menu and moves focus to the page', () => {
        api = mockApi({}, { offline: true })

        const { container } = renderLayout()

        const skip = screen.getByRole('link', { name: 'Skip to content' })
        expect(container.querySelector('a[href], button')).toBe(skip)
        fireEvent.click(skip)
        expect(document.activeElement).toBe(screen.getByRole('main'))
    })

    test('the menu adds no headings ahead of the page heading', () => {
        api = mockApi({}, { offline: true })

        renderLayout()

        expect(screen.queryAllByRole('heading')).toEqual([])
    })

    test("writes the API's title, description, canonical and robots tags for the page into the head", async () => {
        api = mockApi({ '/esports/schedule': unavailable(), '/meta': META })

        renderLayout()

        await waitFor(() => expect(document.title).toBe('Pros | Prosbase'))
        expect(
            document.head
                .querySelector('meta[name="description"]')
                ?.getAttribute('content')
        ).toBe('Every pro player')
        expect(
            document.head
                .querySelector('link[rel="canonical"]')
                ?.getAttribute('href')
        ).toBe('https://prosbase.com/pros')
        expect(
            document.head
                .querySelector('meta[name="robots"]')
                ?.getAttribute('content')
        ).toBe('noindex, follow')
        expect(
            document.head
                .querySelector('meta[property="og:image"]')
                ?.getAttribute('content')
        ).toBe('https://prosbase.com/og.png')
        expect(
            api.requests
                .find(request => request.path.endsWith('/meta'))
                ?.query.get('path')
        ).toBe('/pros')
    })

    test('leaves the head alone when the API has no meta for the page', async () => {
        api = mockApi({}, { offline: true })

        renderLayout()

        await waitFor(() =>
            expect(
                api.requests.some(request => request.path.endsWith('/meta'))
            ).toBe(true)
        )
        expect(
            document.head.querySelector('meta[name="description"]')
        ).toBeNull()
    })

    test('the sidebar button, the page and ⌘K all open the search palette', async () => {
        api = mockApi({}, { offline: true })
        renderLayout()

        fireEvent.click(screen.getByRole('button', { name: /Search\.\.\./ }))
        expect(await screen.findByRole('dialog')).toBeTruthy()
        fireEvent.keyDown(window, { key: 'k', metaKey: true })
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        fireEvent.click(
            screen.getByRole('button', { name: 'Search from the page' })
        )
        expect(await screen.findByRole('dialog')).toBeTruthy()
        fireEvent.keyDown(window, { ctrlKey: true, key: 'K' })
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        fireEvent.keyDown(window, { key: 'k' })
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    test('the menu button opens the mobile menu', async () => {
        api = mockApi({}, { offline: true })
        renderLayout()

        fireEvent.click(screen.getByRole('button', { name: 'Open menu' }))

        expect(await screen.findByRole('dialog')).toBeTruthy()
    })

    test('a new page starts scrolled to the top of the content', async () => {
        api = mockApi({}, { offline: true })
        renderLayout()
        const container = document.getElementById('scroll-container')
        if (!container) throw new Error('No scroll container')
        const scrollTo = vi.fn(() => {})
        container.scrollTo = scrollTo

        act(() => screen.getByRole('link', { name: 'to streams' }).click())

        expect(await screen.findByText('streams page')).toBeTruthy()
        expect(scrollTo).toHaveBeenCalledWith({
            behavior: 'auto',
            left: 0,
            top: 0,
        })
    })

    test('reports a page view per page, not per filter change in the query', async () => {
        api = mockApi({}, { offline: true })
        const pageViews = vi
            .spyOn(analytics, 'trackPageView')
            .mockImplementation(() => {})
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        })
        const router = createMemoryRouter(
            [
                {
                    children: [
                        { element: <Page name="pros" />, path: '/pros' },
                        { element: <Page name="streams" />, path: '/streams' },
                    ],
                    element: <Layout />,
                },
            ],
            { initialEntries: ['/pros'] }
        )
        renderComponent(
            <QueryClientProvider client={queryClient}>
                <RouterProvider router={router} />
            </QueryClientProvider>
        )

        await act(() => router.navigate('/pros?role=mid'))
        await act(() => router.navigate('/pros?role=top'))
        await act(() => router.navigate('/streams'))

        expect(pageViews.mock.calls.map(([page]) => page)).toEqual([
            '/pros',
            '/streams',
        ])
        pageViews.mockRestore()
    })
})

describe('RouteError', () => {
    afterEach(() => vi.restoreAllMocks())

    function Broken(): never {
        throw new Error('render failed')
    }

    test('a page that throws while rendering shows the error page instead', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const router = createMemoryRouter([
            { element: <Broken />, errorElement: <RouteError />, path: '/' },
        ])

        renderComponent(<RouterProvider router={router} />)

        expect(screen.getByText('Something went wrong.')).toBeTruthy()
    })

    test('logs what went wrong, so the failure is not lost behind the generic page', () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        const router = createMemoryRouter([
            { element: <Broken />, errorElement: <RouteError />, path: '/' },
        ])

        renderComponent(<RouterProvider router={router} />)

        expect(
            logged.mock.calls.some(args =>
                args.some(
                    arg =>
                        arg instanceof Error && arg.message === 'render failed'
                )
            )
        ).toBe(true)
        expect(
            logged.mock.calls.some(([first]) => first === 'Route error')
        ).toBe(true)
    })

    test('Try Again loads the page again', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const reload = vi
            .spyOn(window.location, 'reload')
            .mockImplementation(() => {})
        renderComponent(
            <RouterProvider
                router={createMemoryRouter([
                    {
                        element: <Broken />,
                        errorElement: <RouteError />,
                        path: '/',
                    },
                ])}
            />
        )

        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

        expect(reload).toHaveBeenCalledTimes(1)
    })
})
