import { waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'bun:test'
import ReactGA from 'react-ga4'

import { initAnalytics, resetAnalytics, trackPageView } from './analytics.ts'

type GtagWindow = Window & { dataLayer?: IArguments[]; gtag?: unknown }

function commands() {
    return ((window as GtagWindow).dataLayer ?? []).map((args): unknown[] => [
        ...args,
    ])
}

function countPageViews() {
    let count = 0
    for (const [name, target, params] of commands()) {
        if (name === 'event' && target === 'page_view') count++
        const options = params as undefined | { send_page_view?: boolean }
        if (name === 'config' && options?.send_page_view !== false) count++
    }
    return count
}

afterEach(() => {
    const gtagWindow = window as GtagWindow
    delete gtagWindow.dataLayer
    delete gtagWindow.gtag
    document
        .querySelectorAll('script[src*="googletagmanager"]')
        .forEach(script => script.remove())
    ReactGA.reset()
    resetAnalytics()
})

function gtagScript() {
    return document.querySelector('script[src*="googletagmanager"]')
}

async function started() {
    window.dispatchEvent(new Event('pointerdown'))
    await waitFor(() => expect(ReactGA.isInitialized).toBe(true))
}

describe('analytics', () => {
    test('loads gtag only on the first interaction, not during boot or once the page is idle', async () => {
        initAnalytics('G-TEST')
        window.dispatchEvent(new Event('load'))
        await new Promise(resolve => setTimeout(resolve, 50))

        expect(gtagScript()).toBeNull()
        await started()
        expect(gtagScript()).not.toBeNull()
    })

    test('starts on any of the first interactions', async () => {
        for (const event of ['keydown', 'scroll', 'touchstart']) {
            initAnalytics('G-TEST')
            window.dispatchEvent(new Event(event))

            expect(ReactGA.isInitialized).toBe(true)

            delete (window as GtagWindow).dataLayer
            ReactGA.reset()
            resetAnalytics()
        }
    })

    test('counts the landing page once, though the router reports it before gtag starts', async () => {
        initAnalytics('G-TEST')
        trackPageView('/esports')
        await started()

        expect(countPageViews()).toBe(1)
        expect(commands().at(-1)).toEqual([
            'event',
            'page_view',
            { page_path: '/esports' },
        ])
    })

    test('counts each route visited before gtag starts once, in order', async () => {
        initAnalytics('G-TEST')
        trackPageView('/')
        trackPageView('/pros')
        await started()

        expect(countPageViews()).toBe(2)
        expect(commands().at(-1)).toEqual([
            'event',
            'page_view',
            { page_path: '/pros' },
        ])
    })

    test('counts each later route change once', async () => {
        initAnalytics('G-TEST')
        await started()
        trackPageView('/')
        trackPageView('/pros?region=EUW')

        expect(countPageViews()).toBe(2)
        expect(commands().at(-1)).toEqual([
            'event',
            'page_view',
            { page_path: '/pros?region=EUW' },
        ])
    })

    test('starts at once and sends the queued page views when the visitor hides or leaves the page first', async () => {
        for (const leave of [
            () => {
                Object.defineProperty(document, 'visibilityState', {
                    configurable: true,
                    value: 'hidden',
                })
                document.dispatchEvent(new Event('visibilitychange'))
            },
            () => window.dispatchEvent(new Event('pagehide')),
        ]) {
            initAnalytics('G-TEST')
            trackPageView('/esports')

            leave()

            expect(ReactGA.isInitialized).toBe(true)
            expect(commands().at(-1)).toEqual([
                'event',
                'page_view',
                { page_path: '/esports' },
            ])

            await new Promise(resolve => setTimeout(resolve, 20))
            expect(countPageViews()).toBe(1)

            delete (document as { visibilityState?: unknown }).visibilityState
            delete (window as GtagWindow).dataLayer
            ReactGA.reset()
            resetAnalytics()
        }
    })

    test('sends nothing without a measurement id', async () => {
        initAnalytics(undefined)
        trackPageView('/')
        await new Promise(resolve => setTimeout(resolve, 20))

        expect(commands()).toEqual([])
        expect(gtagScript()).toBeNull()
    })
})
