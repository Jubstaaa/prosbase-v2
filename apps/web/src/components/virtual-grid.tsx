import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { VirtuosoGrid } from 'react-virtuoso'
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

function getScrollParent() {
    if (typeof document === 'undefined') return null
    return document.getElementById('scroll-container') ?? document.scrollingElement ?? document.documentElement
}

export function VirtualGrid<T>({ items, columns, estimateRowSize, gap = 12, renderItem, className }: VirtualGridProps<T>) {
    const columnCount = useColumns(columns)
    const scrollParent = useMemo(() => getScrollParent(), [])

    return (
        <VirtuosoGrid
            data={items}
            className={className}
            customScrollParent={scrollParent as HTMLElement | undefined}
            overscan={{ main: estimateRowSize * 8, reverse: estimateRowSize * 14 }}
            increaseViewportBy={{ top: estimateRowSize * 10, bottom: estimateRowSize * 6 }}
            totalCount={items.length}
            listClassName="grid"
            itemClassName="min-w-0"
            components={{
                List: ({ style, children, ...props }) => (
                    <div
                        {...props}
                        style={{
                            ...style,
                            display: 'grid',
                            gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                            gap,
                        }}
                    >
                        {children}
                    </div>
                ),
                Item: ({ children, ...props }) => (
                    <div {...props}>
                        {children}
                    </div>
                ),
            }}
            itemContent={(index, item) => renderItem(item, index)}
            defaultItemHeight={estimateRowSize}
        />
    )
}
