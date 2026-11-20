import ReactGA from 'react-ga4'

// The router reports every page view, the landing page included, so gtag's automatic one on
// `config` would count that first page twice.
export function initAnalytics(measurementId: string | undefined) {
    if (!measurementId) return
    ReactGA.initialize(measurementId, { gtagOptions: { send_page_view: false } })
}

export function trackPageView(page: string) {
    if (!ReactGA.isInitialized) return
    ReactGA.send({ hitType: 'pageview', page })
}
