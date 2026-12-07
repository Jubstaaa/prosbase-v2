import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, mock, test } from 'bun:test'

import { renderComponent } from '@/test/render.tsx'

import { CopyButton } from './copy-button.tsx'

const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

afterEach(() => {
    if (realClipboard)
        Object.defineProperty(navigator, 'clipboard', realClipboard)
    cleanup()
})

describe('CopyButton', () => {
    test('is one tab stop: the copy button is the tooltip trigger, not wrapped in a second button', () => {
        renderComponent(
            <CopyButton tooltip="Copy Riot ID" value="Faker#KR1">
                copy
            </CopyButton>
        )

        const buttons = screen.getAllByRole('button')
        expect(buttons).toHaveLength(1)
        expect(buttons[0]?.tagName).toBe('BUTTON')
        expect(buttons[0]?.getAttribute('aria-label')).toBe('Copy Riot ID')
        expect(document.querySelectorAll('[tabindex="0"], button').length).toBe(
            1
        )
    })

    test('focusing it from the keyboard shows what it copies', async () => {
        renderComponent(
            <CopyButton tooltip="Copy Riot ID" value="Faker#KR1">
                copy
            </CopyButton>
        )

        fireEvent.keyDown(document.body, { key: 'Tab' })
        act(() => screen.getByRole('button', { name: 'Copy Riot ID' }).focus())

        expect((await screen.findByRole('tooltip')).textContent).toContain(
            'Copy Riot ID'
        )
    })

    test('pressing it copies the value and confirms', async () => {
        const writeText = mock((_text: string) => Promise.resolve())
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        })
        renderComponent(
            <CopyButton tooltip="Copy Riot ID" value="Faker#KR1">
                copy
            </CopyButton>
        )

        fireEvent.click(screen.getByRole('button', { name: 'Copy Riot ID' }))

        expect((await screen.findByRole('tooltip')).textContent).toContain(
            'Copied'
        )
        expect(writeText).toHaveBeenCalledWith('Faker#KR1')
    })
})
