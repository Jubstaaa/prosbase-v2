export function getScrollParent(): HTMLElement | undefined {
    if (typeof document === 'undefined') return undefined
    return (
        document.getElementById('scroll-container') ?? document.documentElement
    )
}
