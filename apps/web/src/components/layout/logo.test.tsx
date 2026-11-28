import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import { MemoryRouter } from 'react-router'

import { Logo } from './logo.tsx'

afterEach(cleanup)

function renderLogos(count: number) {
    return render(
        <MemoryRouter>
            {Array.from({ length: count }, (_, index) => (
                <Logo key={index} />
            ))}
        </MemoryRouter>
    )
}

describe('Logo', () => {
    test('is drawn inline, so it needs no request after the bundle has run', () => {
        const { container } = renderLogos(1)

        const link = screen.getByRole('link', { name: 'Prosbase' })
        expect(link.getAttribute('href')).toBe('/')
        expect(link.querySelector('svg')).not.toBeNull()
        expect(container.querySelector('img')).toBeNull()
    })

    test('gives every copy its own gradient ids, so a hidden copy cannot break the visible one', () => {
        const { container } = renderLogos(2)

        const ids = [...container.querySelectorAll('linearGradient')].map(
            gradient => gradient.id
        )
        expect(ids.length).toBe(8)
        expect(new Set(ids).size).toBe(8)
    })
})
