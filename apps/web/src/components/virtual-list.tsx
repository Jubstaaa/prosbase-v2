import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Virtuoso } from 'react-virtuoso'

interface VirtualListProps<T> {
    items: T[]
    estimateSize: number
    renderItem: (item: T, index: number) => ReactNode
    className?: string
}

// Virtuoso's first render is empty until it has measured the scroll parent, so whatever
// sits below the list (Load More, the footer) paints high up and is then pushed down,
// which Lighthouse counts as layout shift. Rendering one screenful up front avoids that.
function initialItemCount(total: number, estimateSize: number) {
    const screenful = typeof window === 'undefined' ? 0 : Math.ceil(window.innerHeight / estimateSize)
    return Math.min(total, screenful)
}

function getScrollParent() {
    if (typeof document === 'undefined') return null
    return document.getElementById('scroll-container') ?? document.scrollingElement ?? document.documentElement
}

export function VirtualList<T>({ items, estimateSize, renderItem, className }: VirtualListProps<T>) {
    const scrollParent = useMemo(() => getScrollParent(), [])

    return (
        <Virtuoso
            data={items}
            className={className}
            customScrollParent={scrollParent as HTMLElement | undefined}
            overscan={{ main: estimateSize * 10, reverse: estimateSize * 18 }}
            increaseViewportBy={{ top: estimateSize * 14, bottom: estimateSize * 8 }}
            totalCount={items.length}
            itemContent={(index, item) => renderItem(item, index)}
            defaultItemHeight={estimateSize}
            initialItemCount={initialItemCount(items.length, estimateSize)}
        />
    )
}
