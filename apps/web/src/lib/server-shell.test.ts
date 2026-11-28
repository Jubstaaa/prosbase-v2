import { afterEach, describe, expect, test } from 'bun:test'

import { firstContentfulPaint, retireServerShell } from './server-shell.ts'

async function frames(count: number) {
    for (let i = 0; i < count; i++) await nextFrame()
}

function nextFrame(): Promise<void> {
    return new Promise(resolve => requestAnimationFrame(() => resolve()))
}

function renderShell() {
    document.body.innerHTML =
        '<div id="pb-shell"><h1>Faker</h1><nav><a href="/pros">Pro Players</a></nav></div><div id="root"></div>'
    return document.getElementById('pb-shell')!
}

afterEach(() => {
    document.body.innerHTML = ''
})

describe('retireServerShell', () => {
    test('takes the shell out of the accessibility tree and tab order at once', () => {
        const shell = renderShell()

        retireServerShell(new Promise(() => {}))

        expect(shell.hasAttribute('inert')).toBe(true)
        expect(shell.isConnected).toBe(true)
    })

    test('keeps the shell until its first paint has been reported, then removes it after two frames', async () => {
        const shell = renderShell()
        let reportPaint = () => {}
        const painted = new Promise<void>(resolve => (reportPaint = resolve))

        retireServerShell(painted)
        await frames(3)
        expect(shell.isConnected).toBe(true)

        reportPaint()
        await painted
        await frames(3)
        expect(shell.isConnected).toBe(false)
        expect(document.getElementById('root')).not.toBeNull()
    })

    test('does nothing on a page without a shell', async () => {
        document.body.innerHTML = '<div id="root"></div>'

        retireServerShell(Promise.resolve())
        await frames(3)

        expect(document.body.innerHTML).toBe('<div id="root"></div>')
    })
})

describe('firstContentfulPaint', () => {
    test('resolves at once where the browser reports no paint entries, so the shell is still removed', async () => {
        const winner = await Promise.race([
            firstContentfulPaint().then(() => 'resolved'),
            frames(1).then(() => 'pending'),
        ])

        expect(winner).toBe('resolved')
    })
})
