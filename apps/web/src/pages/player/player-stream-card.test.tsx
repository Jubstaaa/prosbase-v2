import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'

import { PlayerStreamCard } from './player-stream-card.tsx'

const LIVE = {
    stream: { username: 'faker' },
    type: 'live',
} as Parameters<typeof PlayerStreamCard>[0]['source']

describe('PlayerStreamCard', () => {
    test('leaves the Twitch player to the browser, which knows the page host', () => {
        const html = renderToStaticMarkup(<PlayerStreamCard source={LIVE} />)

        expect(html).not.toContain('<iframe')
        expect(html).toContain('href="https://twitch.tv/faker"')
    })
})
