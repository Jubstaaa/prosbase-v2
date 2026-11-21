import ReactGA from 'react-ga4'

// Page views the router reports before gtag has started; null while analytics is off.
let pendingPages: string[] | null = null
let cancelStart: (() => void) | undefined

// gtag.js was the longest task on every page (~300 ms of script on a phone), so it waits until
// the page has loaded and the main thread is idle instead of competing with the first render.
// Safari has no requestIdleCallback; a zero timeout after `load` is the closest it gets.
// A visitor who hides or leaves the page first starts it at once, so their page views are not
// simply dropped: a hidden tab stays alive and sends them. A page that is actually unloading
// may still go before gtag.js has downloaded, which loses those hits; starting gtag at boot to
// avoid that would put its cost back on every visitor's first render.
function afterLoadWhenIdleOrHidden(start: () => void): () => void {
    let cancelIdle = () => {}
    let started = false

    const startOnce = () => {
        if (started) return
        started = true
        cleanup()
        start()
    }
    const scheduleIdle = () => {
        if (typeof window.requestIdleCallback === 'function') {
            const handle = window.requestIdleCallback(startOnce, { timeout: 5000 })
            cancelIdle = () => window.cancelIdleCallback(handle)
        } else {
            const handle = setTimeout(startOnce, 0)
            cancelIdle = () => clearTimeout(handle)
        }
    }
    const startIfHidden = () => {
        if (document.visibilityState === 'hidden') startOnce()
    }
    function cleanup() {
        window.removeEventListener('load', scheduleIdle)
        window.removeEventListener('pagehide', startOnce)
        document.removeEventListener('visibilitychange', startIfHidden)
        cancelIdle()
    }

    window.addEventListener('pagehide', startOnce)
    document.addEventListener('visibilitychange', startIfHidden)
    if (document.readyState === 'complete') scheduleIdle()
    else window.addEventListener('load', scheduleIdle, { once: true })

    return cleanup
}

function sendPageView(page: string) {
    ReactGA.send({ hitType: 'pageview', page })
}

// The router reports every page view, the landing page included, so gtag's automatic one on
// `config` would count that first page twice.
export function initAnalytics(measurementId: string | undefined) {
    if (!measurementId) return
    pendingPages = []
    cancelStart = afterLoadWhenIdleOrHidden(() => {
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
