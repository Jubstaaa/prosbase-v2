// The layout scrolls #scroll-container rather than the window, so virtual lists measure
// against it; outside the layout they fall back to the page itself.
export function getScrollParent(): HTMLElement | undefined {
    if (typeof document === 'undefined') return undefined
    return document.getElementById('scroll-container') ?? document.documentElement
}
