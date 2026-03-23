import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { useVirtualList } from '@/hooks/use-virtual-list.ts'
import { useColumns } from '@/hooks/use-columns.ts'

interface BreakpointColumns {
    default: number
    sm?: number
    md?: number
    lg?: number
    xl?: number
    '2xl'?: number
}

interface VirtualGridProps<T> {
    items: T[]
    columns: BreakpointColumns
    estimateRowSize: number
    gap?: number
    renderItem: (item: T, index: number) => ReactNode
    className?: string
}

export function VirtualGrid<T>({ items, columns, estimateRowSize, gap = 12, renderItem, className }: VirtualGridProps<T>) {
    const columnCount = useColumns(columns)

    const rows = useMemo(() => {
        const result: T[][] = []
        for (let i = 0; i < items.length; i += columnCount) {
            result.push(items.slice(i, i + columnCount))
        }
        return result
    }, [items, columnCount])

    const { virtualizer, containerRef } = useVirtualList(rows.length, estimateRowSize)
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
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                                gap,
                                paddingBottom: gap,
                            }}
                        >
                            {rows[vItem.index].map((item, colIdx) => {
                                const globalIdx = vItem.index * columnCount + colIdx
                                return <div key={globalIdx}>{renderItem(item, globalIdx)}</div>
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
