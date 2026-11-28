import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { renderRoute } from '@/test/render.tsx'

import { NotFoundPage } from './not-found.tsx'

afterEach(cleanup)

describe('NotFoundPage', () => {
    test('says the page does not exist and links home', () => {
        renderRoute(<NotFoundPage />)

        expect(
            screen.getByRole('heading', { name: 'Page Not Found' })
        ).toBeTruthy()
        expect(
            screen.getByRole('link', { name: 'Go Home' }).getAttribute('href')
        ).toBe('/')
    })
})
