import ReactGA from 'react-ga4'

// Page views the router reports before gtag has started; null while analytics is off.
let pendingPages: string[] | null = null
let cancelStart: (() => void) | undefined

// gtag.js was the longest task on every page (~300 ms of script on a phone), so it waits until
// the page has loaded and the main thread is idle instead of competing with the first render.
// Safari has no requestIdleCallback; a zero timeout after `load` is the closest it gets.
function afterLoadWhenIdle(start: () => void): () => void {
    let cancelIdle = () => {}
    const scheduleIdle = () => {
        if (typeof window.requestIdleCallback === 'function') {
            const handle = window.requestIdleCallback(start, { timeout: 5000 })
            cancelIdle = () => window.cancelIdleCallback(handle)
        } else {
            const handle = setTimeout(start, 0)
            cancelIdle = () => clearTimeout(handle)
        }
    }

    if (document.readyState === 'complete') {
        scheduleIdle()
        return () => cancelIdle()
    }
    window.addEventListener('load', scheduleIdle, { once: true })
    return () => {
        window.removeEventListener('load', scheduleIdle)
        cancelIdle()
    }
}

function sendPageView(page: string) {
    ReactGA.send({ hitType: 'pageview', page })
}

// The router reports every page view, the landing page included, so gtag's automatic one on
// `config` would count that first page twice.
export function initAnalytics(measurementId: string | undefined) {
    if (!measurementId) return
    pendingPages = []
    cancelStart = afterLoadWhenIdle(() => {
        ReactGA.initialize(measurementId, { gtagOptions: { send_page_view: false } })
        const pages = pendingPages ?? []
        pendingPages = null
        pages.forEach(sendPageView)
    })
}

export function trackPageView(page: string) {
    if (ReactGA.isInitialized) sendPageView(page)
    else pendingPages?.push(page)
}

/** Test seam: drops queued page views and a start that has not run yet. */
export function resetAnalytics(): void {
    cancelStart?.()
    cancelStart = undefined
    pendingPages = null
}
