import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'

import { Flag } from './flag.tsx'

afterEach(cleanup)

describe('Flag', () => {
    test('an unknown country is a labelled image, not a tab stop of its own', () => {
        render(
            <a href="/player/faker">
                <Flag code={null} />
                Faker
            </a>,
        )

        expect(screen.queryByRole('button')).toBeNull()
        expect(document.querySelector('[tabindex]')).toBeNull()
        const flag = screen.getByRole('img', { name: 'Unknown country' })
        expect(flag.getAttribute('title')).toBe('Unknown country')
    })

    test('a known country shows its flag with the country code as its title', () => {
        render(<Flag code="kr" />)

        expect(document.querySelector('[title="KR"]')).not.toBeNull()
        expect(screen.queryByRole('button')).toBeNull()
    })
})
