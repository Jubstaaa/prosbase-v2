import ReactGA from 'react-ga4'

let pendingPages: null | string[] = null
let cancelStart: (() => void) | undefined

export function initAnalytics(measurementId: string | undefined) {
    if (!measurementId) return
    pendingPages = []
    cancelStart = afterLoadWhenIdleOrHidden(() => {
        ReactGA.initialize(measurementId, {
            gtagOptions: { send_page_view: false },
        })
        const pages = pendingPages ?? []
        pendingPages = null
        pages.forEach(sendPageView)
    })
}

export function resetAnalytics(): void {
    cancelStart?.()
    cancelStart = undefined
    pendingPages = null
}

export function trackPageView(page: string) {
    if (ReactGA.isInitialized) sendPageView(page)
    else pendingPages?.push(page)
}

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
            const handle = window.requestIdleCallback(startOnce, {
                timeout: 5000,
            })
            cancelIdle = () => {
                window.cancelIdleCallback(handle)
            }
        } else {
            const handle = setTimeout(startOnce, 0)
            cancelIdle = () => {
                clearTimeout(handle)
            }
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
