const SERVER_RENDERED_ITEMS = 50

export function getScrollParent(): HTMLElement | undefined {
    if (typeof document === 'undefined') return undefined
    return (
        document.getElementById('scroll-container') ?? document.documentElement
    )
}

export function initialItemCount(total: number): number {
    return Math.min(total, SERVER_RENDERED_ITEMS)
}
