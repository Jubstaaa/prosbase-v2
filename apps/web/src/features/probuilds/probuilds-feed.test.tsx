import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, screen } from '@testing-library/react'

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
})
