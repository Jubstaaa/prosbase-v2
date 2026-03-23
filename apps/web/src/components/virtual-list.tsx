import type { ReactNode } from 'react'
import { useVirtualList } from '@/hooks/use-virtual-list.ts'

interface VirtualListProps<T> {
    items: T[]
    estimateSize: number
    renderItem: (item: T, index: number) => ReactNode
    className?: string
}

export function VirtualList<T>({ items, estimateSize, renderItem, className }: VirtualListProps<T>) {
    const { virtualizer, containerRef } = useVirtualList(items.length, estimateSize)
    const virtualItems = virtualizer.getVirtualItems()

    return (
        <div ref={containerRef} className={className}>
            <div
                style={{
                    height: virtualizer.getTotalSize(),
                    position: 'relative',
                    width: '100%',
                }}
            >
                {virtualItems.map((vItem) => (
                    <div
                        key={vItem.key}
                        data-index={vItem.index}
                        ref={virtualizer.measureElement}
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            transform: `translateY(${vItem.start - virtualizer.options.scrollMargin}px)`,
                        }}
                    >
                        {renderItem(items[vItem.index], vItem.index)}
                    </div>
                ))}
            </div>
        </div>
    )
}
