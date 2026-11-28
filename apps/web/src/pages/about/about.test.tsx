import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { renderRoute } from '@/test/render.tsx'

import { AboutPage } from './about.tsx'

afterEach(cleanup)

describe('AboutPage', () => {
    test('explains where the data comes from and how to reach the team', () => {
        renderRoute(<AboutPage />)

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: 'How Prosbase Works',
            })
        ).toBeTruthy()
        expect(
            screen.getByRole('heading', { name: 'Where the data comes from' })
        ).toBeTruthy()
        const hrefs = screen
            .getAllByRole('link')
            .map(link => link.getAttribute('href'))
        expect(hrefs).toContain('/ghosts')
        expect(hrefs).toContain('mailto:contact@prosbase.com')
    })

    test('links inside the text are underlined, not told apart by colour alone', () => {
        renderRoute(<AboutPage />)

        for (const link of screen.getAllByRole('link'))
            expect(link.className.split(' ')).toContain('underline')
    })
})
