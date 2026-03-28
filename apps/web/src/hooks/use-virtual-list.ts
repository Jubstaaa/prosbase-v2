import { useRef, useState, useCallback, useEffect } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'

export function useVirtualList(count: number, estimateSize = 48) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const scrollElementRef = useRef<HTMLElement | null>(null)
    const [scrollMargin, setScrollMargin] = useState(0)

    const getScrollElement = useCallback(() => {
        if (!scrollElementRef.current) {
            scrollElementRef.current =
                document.getElementById('scroll-container')
                ?? document.scrollingElement as HTMLElement | null
                ?? document.documentElement
        }
        return scrollElementRef.current
    }, [])

    useEffect(() => {
        const scrollEl = getScrollElement()
        const containerEl = containerRef.current
        if (scrollEl && containerEl) {
            const scrollRect = scrollEl.getBoundingClientRect()
            const containerRect = containerEl.getBoundingClientRect()
            setScrollMargin(containerRect.top - scrollRect.top + scrollEl.scrollTop)
        }
    })

    const virtualizer = useVirtualizer({
        count,
        getScrollElement,
        estimateSize: () => estimateSize,
        overscan: 10,
        scrollMargin,
    })

    return { virtualizer, containerRef }
}
