import type { ReactNode } from 'react'

import { useMemo } from 'react'
import { Virtuoso } from 'react-virtuoso'

import { getScrollParent } from './virtual-scroll.utils.ts'

interface VirtualListProps<T> {
    className?: string
    estimateSize: number
    items: T[]
    renderItem: (item: T, index: number) => ReactNode
}

export function VirtualList<T>({
    className,
    estimateSize,
    items,
    renderItem,
}: VirtualListProps<T>) {
    const scrollParent = useMemo(() => getScrollParent(), [])

    return (
        <Virtuoso
            data={items}
            defaultItemHeight={estimateSize}
            increaseViewportBy={{
                bottom: estimateSize * 8,
                top: estimateSize * 14,
            }}
            initialItemCount={initialItemCount(items.length, estimateSize)}
            itemContent={(index, item) => renderItem(item, index)}
            overscan={{ main: estimateSize * 10, reverse: estimateSize * 18 }}
            totalCount={items.length}
            {...(className === undefined ? {} : { className })}
            {...(scrollParent === undefined
                ? {}
                : { customScrollParent: scrollParent })}
        />
    )
}

function initialItemCount(total: number, estimateSize: number) {
    const screenful =
        typeof window === 'undefined'
            ? 0
            : Math.ceil(window.innerHeight / estimateSize)
    return Math.min(total, screenful)
}
