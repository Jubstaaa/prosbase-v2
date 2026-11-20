import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useOverlayState } from '@heroui/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { MobileMenu } from './mobile-menu.tsx'

afterEach(cleanup)

function OpenMenu() {
    const state = useOverlayState({ defaultOpen: true })
    return <MobileMenu state={state} onOpenSearch={() => {}} />
}

function renderOpenMenu() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { enabled: false } } })
    return render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={['/']}>
                <OpenMenu />
                <Routes>
                    <Route path="*" element={null} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    )
}

describe('MobileMenu', () => {
    test('closes when a menu link is followed', async () => {
        renderOpenMenu()
        expect(screen.getByRole('dialog')).toBeDefined()

        fireEvent.click(screen.getByRole('link', { name: /Streams/ }))

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    test('closes when the logo is followed', async () => {
        renderOpenMenu()

        fireEvent.click(screen.getByRole('link', { name: 'Prosbase' }))

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })
})
