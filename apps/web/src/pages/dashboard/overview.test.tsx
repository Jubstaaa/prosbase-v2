import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { renderRoute } from '@/test/render.tsx'

import { DashboardOverviewPage } from './overview.tsx'

afterEach(cleanup)

describe('DashboardOverviewPage', () => {
    test('links to every dashboard tool', () => {
        renderRoute(<DashboardOverviewPage />)

        const links = screen
            .getAllByRole('link')
            .map(link => link.getAttribute('href'))
        expect(links).toEqual([
            '/dashboard/assign',
            '/dashboard/players',
            '/dashboard/seasons',
            '/dashboard/pentakills',
            '/dashboard/pentakill-videos',
            '/dashboard/profile-requests',
        ])
        expect(
            screen.getByRole('link', { name: /Profile Requests/ })
        ).toBeTruthy()
    })
})
