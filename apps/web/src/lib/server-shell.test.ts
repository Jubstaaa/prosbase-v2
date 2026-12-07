import { describe, expect, test } from 'bun:test'

import { firstContentfulPaint } from './server-shell.ts'

function nextFrame(): Promise<void> {
    return new Promise(resolve => requestAnimationFrame(() => resolve()))
}

describe('firstContentfulPaint', () => {
    test('resolves at once where the browser reports no paint entries, so the shell is still removed', async () => {
        const winner = await Promise.race([
            firstContentfulPaint().then(() => 'resolved'),
            nextFrame().then(() => 'pending'),
        ])

        expect(winner).toBe('resolved')
    })
})
