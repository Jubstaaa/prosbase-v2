import { afterEach, describe, expect, mock, test } from 'bun:test'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { SocialLinks } from './social-links.tsx'

const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

function stubClipboard(writeText: (text: string) => Promise<void>) {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}

afterEach(() => {
    if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard)
    cleanup()
})

describe('SocialLinks', () => {
    test('opens web addresses in a new tab, adding the scheme a bare domain lacks', () => {
        render(
            <SocialLinks
                links={[
                    { platform: 'TWITTER', link: 'https://x.com/faker' },
                    { platform: 'TWITCH', link: 'twitch.tv/faker' },
                ]}
            />,
        )

        const twitter = screen.getByRole('link', { name: 'Twitter' })
        expect(twitter.getAttribute('href')).toBe('https://x.com/faker')
        expect(twitter.getAttribute('target')).toBe('_blank')
        expect(twitter.getAttribute('rel')).toBe('noopener noreferrer')
        expect(screen.getByRole('link', { name: 'Twitch' }).getAttribute('href')).toBe('https://twitch.tv/faker')
    })

    test('each link is one tab stop, the whole tile, and its own tooltip trigger', async () => {
        render(<SocialLinks links={[{ platform: 'TWITTER', link: 'https://x.com/faker' }]} />)

        const twitter = screen.getByRole('link', { name: 'Twitter' })
        expect(screen.queryByRole('button')).toBeNull()
        expect(twitter.parentElement?.closest('[tabindex], a, button')).toBeNull()
        expect(twitter.className).toContain('h-9')
        expect(twitter.className).toContain('w-9')

        // Keyboard focus, which is when react-aria shows a tooltip without a hover.
        fireEvent.keyDown(document.body, { key: 'Tab' })
        act(() => twitter.focus())
        expect((await screen.findByRole('tooltip')).textContent).toBe('Twitter')
    })

    test('a handle copy button fills its tile too', () => {
        render(<SocialLinks links={[{ platform: 'DISCORD', link: 'faker#0001' }]} />)

        const copy = screen.getByRole('button', { name: /click to copy/ })
        expect(copy.className).toContain('h-9')
        expect(copy.className).toContain('w-9')
    })

    test('leaves out platforms it has no icon for, and renders nothing when none are left', () => {
        const { container } = render(
            <SocialLinks
                links={[
                    { platform: 'LOLPROS', link: 'https://lolpros.gg/player/faker' },
                    { platform: 'MYSPACE', link: 'https://myspace.com/faker' },
                ]}
            />,
        )

        expect(container.innerHTML).toBe('')
    })

    test('a handle that is not an address is copied, and the button confirms it', async () => {
        const writeText = mock((_text: string) => Promise.resolve())
        stubClipboard(writeText)
        render(<SocialLinks links={[{ platform: 'DISCORD', link: ' faker#0001 ' }]} />)

        const copy = screen.getByRole('button', { name: 'Discord: faker#0001 · click to copy' })
        expect(screen.queryByRole('link')).toBeNull()
        fireEvent.click(copy)

        expect(writeText).toHaveBeenCalledWith('faker#0001')
        expect((await screen.findByRole('tooltip')).textContent).toContain('Copied')
    })

    test('a refused clipboard write does not claim the handle was copied', async () => {
        stubClipboard(() => Promise.reject(new Error('denied')))
        const warn = mock(() => {})
        const realWarn = console.warn
        console.warn = warn
        try {
            render(<SocialLinks links={[{ platform: 'DISCORD', link: 'faker#0001' }]} />)

            fireEvent.click(screen.getByRole('button', { name: /click to copy/ }))

            await waitFor(() => expect(warn).toHaveBeenCalled())
            expect(screen.queryByText('Copied')).toBeNull()
        } finally {
            console.warn = realWarn
        }
    })
})
