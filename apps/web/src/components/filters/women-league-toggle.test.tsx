import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, mock, test } from 'bun:test'

import { renderComponent } from '@/test/render.tsx'

import { WomenLeagueToggle } from './women-league-toggle.tsx'

afterEach(cleanup)

describe('WomenLeagueToggle', () => {
    test('is a single pressed/unpressed button, not a button nested in another one', () => {
        renderComponent(<WomenLeagueToggle active onClick={() => {}} />)

        const buttons = screen.getAllByRole('button')
        expect(buttons).toHaveLength(1)
        expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true')
    })

    test('focusing it from the keyboard explains which leagues count', async () => {
        renderComponent(<WomenLeagueToggle active={false} onClick={() => {}} />)

        fireEvent.keyDown(document.body, { key: 'Tab' })
        act(() => screen.getByRole('button', { name: 'Women' }).focus())

        expect((await screen.findByRole('tooltip')).textContent).toContain(
            "women's and marginalized-gender leagues"
        )
    })

    test('pressing it asks the page to flip the filter', () => {
        const onClick = mock(() => {})
        renderComponent(<WomenLeagueToggle active={false} onClick={onClick} />)

        fireEvent.click(screen.getByRole('button', { name: 'Women' }))

        expect(onClick).toHaveBeenCalledTimes(1)
    })
})
