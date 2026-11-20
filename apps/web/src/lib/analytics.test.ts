import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import ReactGA from 'react-ga4'

import { initAnalytics, trackPageView } from './analytics.ts'

type GtagCommand = [string, ...unknown[]]

let commands: GtagCommand[] = []

// gtag.js sends a page_view for every `config` command unless it says send_page_view: false.
function countPageViews() {
    let count = 0
    for (const [name, target, params] of commands) {
        if (name === 'event' && target === 'page_view') count++
        const options = params as { send_page_view?: boolean } | undefined
        if (name === 'config' && options?.send_page_view !== false) count++
    }
    return count
}

beforeEach(() => {
    commands = []
    ReactGA.reset()
    Object.assign(globalThis, { window: { gtag: (...args: GtagCommand) => commands.push(args) } })
})

afterEach(() => {
    Reflect.deleteProperty(globalThis, 'window')
    ReactGA.reset()
})

describe('analytics', () => {
    test('counts the landing page once', () => {
        initAnalytics('G-TEST')
        trackPageView('/esports')

        expect(countPageViews()).toBe(1)
    })

    test('counts each later route change once', () => {
        initAnalytics('G-TEST')
        trackPageView('/')
        trackPageView('/pros?region=EUW')

        expect(countPageViews()).toBe(2)
        expect(commands.at(-1)).toEqual(['event', 'page_view', { page_path: '/pros?region=EUW' }])
    })

    test('sends nothing without a measurement id', () => {
        initAnalytics(undefined)
        trackPageView('/')

        expect(commands).toEqual([])
    })
})
