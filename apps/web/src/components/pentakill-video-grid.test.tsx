import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'

import { mockApi, renderRoute } from '@/test/render.tsx'

import { PentakillVideoGrid } from './pentakill-video-grid.tsx'

let api = mockApi()
api.restore()

afterEach(() => {
    api.restore()
    cleanup()
})

const ROW = {
    championId: 222,
    id: 1,
    url: 'https://www.youtube.com/watch?v=abc123&t=42s',
}

describe('PentakillVideoGrid', () => {
    test('shows a poster that is a single play button, not a control inside an image', () => {
        api = mockApi({}, { offline: true })

        renderRoute(<PentakillVideoGrid rows={[ROW]} />)

        const play = screen.getByRole('button', {
            name: 'Play Pentakill video',
        })
        expect(play.closest('[role="img"]')).toBeNull()
        expect(play.querySelector('img')?.getAttribute('src')).toBe(
            'https://i.ytimg.com/vi_webp/abc123/hqdefault.webp'
        )
        expect(screen.queryByTitle('Pentakill video')).toBeNull()
    })

    test('pressing play swaps in the player at the linked start time', () => {
        api = mockApi({}, { offline: true })

        renderRoute(<PentakillVideoGrid rows={[ROW]} />)
        fireEvent.click(
            screen.getByRole('button', { name: 'Play Pentakill video' })
        )

        const player = screen.getByTitle('Pentakill video')
        expect(player.tagName).toBe('IFRAME')
        expect(player.getAttribute('src')).toBe(
            'https://www.youtube-nocookie.com/embed/abc123?autoplay=1&start=42'
        )
        expect(
            screen.queryByRole('button', { name: 'Play Pentakill video' })
        ).toBeNull()
    })

    test('moves focus to the player, so keyboard focus is not lost with the button it replaces', () => {
        api = mockApi({}, { offline: true })

        renderRoute(<PentakillVideoGrid rows={[ROW]} />)
        fireEvent.click(
            screen.getByRole('button', { name: 'Play Pentakill video' })
        )

        expect(document.activeElement).toBe(
            screen.getByTitle('Pentakill video')
        )
    })
})
