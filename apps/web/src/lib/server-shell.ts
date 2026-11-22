// The web server paints a shell (heading, intro, hero image) next to #root so the first paint
// has real content, and that paint is the page's LCP. Chrome drops an LCP candidate whose node
// is removed before the paint is presented, and on a busy main thread the first paint was
// reported only after React had already committed. So the shell stays until that report and two
// more frames, by which time React's layout has been presented on top of it.

/** Resolves once the first contentful paint has been reported, or at once where it never will be. */
export function firstContentfulPaint(): Promise<void> {
    const supported = typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes.includes('paint')
    // A page loaded in a background tab gets no paint entries until it is shown.
    if (!supported || document.visibilityState === 'hidden') return Promise.resolve()
    if (performance.getEntriesByName('first-contentful-paint').length > 0) return Promise.resolve()

    return new Promise((resolve) => {
        const observer = new PerformanceObserver((list) => {
            if (list.getEntriesByName('first-contentful-paint').length === 0) return
            observer.disconnect()
            resolve()
        })
        observer.observe({ type: 'paint', buffered: true })
    })
}

/** Call after React's first commit: the shell leaves the accessibility tree now and the DOM once its paint is reported. */
export function retireServerShell(painted: Promise<void> = firstContentfulPaint()): void {
    const shell = document.getElementById('pb-shell')
    if (!shell) return

    // React's layout now carries the page's only <main>, skip link and h1. inert takes the shell
    // out of the accessibility tree and the tab order, so assistive tech never meets two of each.
    shell.setAttribute('inert', '')
    void painted.then(() => requestAnimationFrame(() => requestAnimationFrame(() => shell.remove())))
}
