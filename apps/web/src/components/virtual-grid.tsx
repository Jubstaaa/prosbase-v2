import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { getScrollParent } from './virtual-scroll.utils.ts'
import { VirtuosoGrid } from 'react-virtuoso'
import type { GridComponents } from 'react-virtuoso'
import { useColumns } from '@/components/use-columns.ts'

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

interface GridLayout {
    columnCount: number
    gap: number
}

const GRID_COMPONENTS: GridComponents<GridLayout> = {
    List: ({ context, style, children, ...props }) => (
        <div
            {...props}
            style={{
                ...style,
                display: 'grid',
                gridTemplateColumns: `repeat(${context?.columnCount ?? 1}, minmax(0, 1fr))`,
                gap: context?.gap,
            }}
        >
            {children}
        </div>
    ),
    Item: ({ context, children, ...props }) => <div {...props}>{children}</div>,
}

export function VirtualGrid<T>({ items, columns, estimateRowSize, gap = 12, renderItem, className }: VirtualGridProps<T>) {
    const columnCount = useColumns(columns)
    const scrollParent = useMemo(() => getScrollParent(), [])
    const layout = useMemo<GridLayout>(() => ({ columnCount, gap }), [columnCount, gap])
    // Virtuoso is zero high until it has measured its rows, so whatever follows the grid (Load
    // More, the footer) paints right below the filters and is pushed down a frame later: the
    // layout shift /pros reported when its skeleton turned into rows. The estimate (a row and the
    // gap below it) holds that space only until the real rows are measured, so an overestimate
    // never leaves a gap under them.
    const [isMeasured, setIsMeasured] = useState(false)
    const reservedHeight = isMeasured ? undefined : Math.max(0, Math.ceil(items.length / columnCount) * estimateRowSize - gap)

    return (
        <VirtuosoGrid
            data={items}
            className={className}
            style={{ minHeight: reservedHeight }}
            readyStateChanged={(ready) => {
                if (ready) setIsMeasured(true)
            }}
            customScrollParent={scrollParent}
            overscan={{ main: estimateRowSize * 8, reverse: estimateRowSize * 14 }}
            increaseViewportBy={{ top: estimateRowSize * 10, bottom: estimateRowSize * 6 }}
            totalCount={items.length}
            listClassName="grid"
            itemClassName="min-w-0"
            context={layout}
            components={GRID_COMPONENTS}
            itemContent={(index, item) => renderItem(item, index)}
        />
    )
}
