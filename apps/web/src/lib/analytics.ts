import ReactGA from 'react-ga4'

let pendingPages: null | string[] = null
let cancelStart: (() => void) | undefined

export function initAnalytics(measurementId: string | undefined) {
    if (!measurementId) return
    pendingPages = []
    cancelStart = onFirstInteractionOrHidden(() => {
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

const FIRST_INTERACTIONS = ['keydown', 'pointerdown', 'scroll', 'touchstart']

function onFirstInteractionOrHidden(start: () => void): () => void {
    let started = false

    const startOnce = () => {
        if (started) return
        started = true
        cleanup()
        start()
    }
    const startIfHidden = () => {
        if (document.visibilityState === 'hidden') startOnce()
    }
    function cleanup() {
        for (const event of FIRST_INTERACTIONS)
            window.removeEventListener(event, startOnce)
        window.removeEventListener('pagehide', startOnce)
        document.removeEventListener('visibilitychange', startIfHidden)
    }

    for (const event of FIRST_INTERACTIONS)
        window.addEventListener(event, startOnce, { passive: true })
    window.addEventListener('pagehide', startOnce)
    document.addEventListener('visibilitychange', startIfHidden)

    return cleanup
}

function sendPageView(page: string) {
    ReactGA.send({ hitType: 'pageview', page })
}
