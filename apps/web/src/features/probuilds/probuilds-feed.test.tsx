import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react'

import { failRequestsExcept, renderRoute } from '@/test/render.tsx'
import { ProbuildsFeed } from './probuilds-feed.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

describe('ProbuildsFeed', () => {
    test('reports a failed load instead of saying there are no builds', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })

        renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)

        expect((await screen.findByRole('alert')).textContent).toContain('Failed to load')
        expect(screen.queryByText('No builds found')).toBeNull()
    })

    test('region toggles say whether they are on, not only by colour', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })
        const { queryClient } = renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)
        await screen.findByRole('alert')

        expect(screen.getByRole('button', { name: 'ALL', pressed: true })).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'EUW', pressed: false }))
        expect(screen.getByRole('button', { name: 'EUW', pressed: true })).toBeTruthy()
        expect(screen.getByRole('button', { name: 'ALL', pressed: false })).toBeTruthy()
        // Let the request the toggle started land while the test still owns the screen.
        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })

    test('one role at a time is pressed, and pressing it again clears it', async () => {
        restoreFetch = failRequestsExcept({ '/probuilds/patches': ['16.1'] })
        const { queryClient } = renderRoute(<ProbuildsFeed emptyMessage="No builds found" />)
        await screen.findByRole('alert')

        expect(screen.getByRole('toolbar', { name: 'Roles' })).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'mid', pressed: false }))
        fireEvent.click(screen.getByRole('button', { name: 'top', pressed: false }))
        expect(screen.getByRole('button', { name: 'top', pressed: true })).toBeTruthy()
        expect(screen.getByRole('button', { name: 'mid', pressed: false })).toBeTruthy()

        fireEvent.click(screen.getByRole('button', { name: 'top', pressed: true }))
        expect(screen.getByRole('button', { name: 'top', pressed: false })).toBeTruthy()
        // Let the request the toggle started land while the test still owns the screen.
        await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    })
})
