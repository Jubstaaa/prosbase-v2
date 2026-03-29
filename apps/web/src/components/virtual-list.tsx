import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Virtuoso } from 'react-virtuoso'

interface VirtualListProps<T> {
    items: T[]
    estimateSize: number
    renderItem: (item: T, index: number) => ReactNode
    className?: string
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
        />
    )
}
