import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { failRequestsExcept, renderRoute } from '@/test/render.tsx'

import { HomePage } from './home.tsx'

let restoreFetch = () => {}

afterEach(() => {
    restoreFetch()
    cleanup()
})

function section(title: string) {
    const heading = screen.getByRole('heading', { name: title })
    const element = heading.closest('section')
    if (!element) throw new Error(`No section around ${title}`)
    return element
}

describe('HomePage', () => {
    test('says which sections failed to load instead of showing them as empty', async () => {
        restoreFetch = failRequestsExcept()

        renderRoute(<HomePage />)

        await screen.findAllByRole('alert')
        for (const title of [
            'Live Now',
            'Top Ranked Pros',
            'Latest Pro Builds',
            'Most Played Champions',
            'Recent Pentakills',
        ]) {
            expect(
                within(section(title)).getByRole('alert').textContent
            ).toContain('Failed to load')
        }
        expect(
            screen.queryByText('No pro players are streaming right now.')
        ).toBeNull()
    })
})
