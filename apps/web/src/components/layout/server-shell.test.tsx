import type { RouteMeta } from '@prosbase/shared/api'

import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { ServerShell } from './server-shell.tsx'

const META: RouteMeta = {
    canonical: 'https://prosbase.com/player/faker',
    description: 'Pro player',
    h1: 'Faker',
    intro: 'Mid laner for T1.',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
    title: 'Faker',
}

function shell(meta: RouteMeta) {
    return renderToStaticMarkup(<ServerShell meta={meta} />)
}

describe('ServerShell', () => {
    test('renders the heading, intro and section links, out of the tab order', () => {
        const html = shell(META)

        expect(html).toStartWith('<div id="pb-shell" inert="">')
        expect(html).toContain('<h1>Faker</h1><p>Mid laner for T1.</p>')
        expect(html).toContain('<a href="/pros">Pro Players</a>')
    })

    test('renders nothing without a heading', () => {
        expect(shell({ ...META, h1: '' })).toBe('')
    })

    test('puts the champion splash above the body', () => {
        expect(shell({ ...META, championId: 'Ahri' })).toMatch(
            /<div id="pb-shell" inert=""><img [^>]*class="pb-shell-splash"[^>]*\/><div class="pb-shell-body"><h1>/
        )
    })

    test('paints the player photo inside the body', () => {
        expect(
            shell({ ...META, playerPhoto: 'https://example.com/faker.png' })
        ).toMatch(/<div class="pb-shell-body"><img [^>]*class="pb-shell-photo"/)
    })

    test('has no hero image on pages without one', () => {
        expect(shell(META)).not.toContain('<img')
    })
})
