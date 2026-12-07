import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'

import { renderComponent } from '@/test/render.tsx'

import { MobileMenu } from './mobile-menu.tsx'

afterEach(cleanup)

function OpenMenu() {
    const [open, setOpen] = useState(true)
    return (
        <MobileMenu
            onOpenChange={setOpen}
            onOpenSearch={() => {}}
            open={open}
        />
    )
}

function renderOpenMenu() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { enabled: false } },
    })
    return renderComponent(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={['/']}>
                <OpenMenu />
                <Routes>
                    <Route element={null} path="*" />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>
    )
}

describe('MobileMenu', () => {
    test('closes when a menu link is followed', async () => {
        renderOpenMenu()
        expect(screen.getByRole('dialog')).toBeDefined()

        fireEvent.click(screen.getByRole('link', { name: /Streams/ }))

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    test('the Pros & Teams group opens without being a heading', async () => {
        renderOpenMenu()

        const group = screen.getByRole('button', { name: 'Pros & Teams' })
        expect(group.closest('h1, h2, h3, h4, h5, h6')).toBeNull()
        expect(group.getAttribute('aria-expanded')).toBe('false')
        fireEvent.click(group)

        await waitFor(() =>
            expect(group.getAttribute('aria-expanded')).toBe('true')
        )
        expect(screen.getByRole('link', { name: /Teams/ })).toBeTruthy()
    })

    test('closes when the logo is followed', async () => {
        renderOpenMenu()

        fireEvent.click(screen.getByRole('link', { name: 'Prosbase' }))

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })
})
