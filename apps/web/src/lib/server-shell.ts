export function firstContentfulPaint(): Promise<void> {
    const supported =
        typeof PerformanceObserver !== 'undefined' &&
        PerformanceObserver.supportedEntryTypes.includes('paint')

    if (!supported || document.visibilityState === 'hidden')
        return Promise.resolve()
    if (performance.getEntriesByName('first-contentful-paint').length > 0)
        return Promise.resolve()

    return new Promise(resolve => {
        const observer = new PerformanceObserver(list => {
            if (list.getEntriesByName('first-contentful-paint').length === 0)
                return
            observer.disconnect()
            resolve()
        })
        observer.observe({ buffered: true, type: 'paint' })
    })
}
