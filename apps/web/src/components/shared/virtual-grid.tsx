import type { ReactNode } from 'react'
import type { GridComponents } from 'react-virtuoso'

import { useMemo, useState } from 'react'
import { VirtuosoGrid } from 'react-virtuoso'

import { useColumns } from '@/hooks/use-columns.ts'

import { getScrollParent, initialItemCount } from './virtual-scroll.utils.ts'

interface BreakpointColumns {
    '2xl'?: number
    'default': number
    'lg'?: number
    'md'?: number
    'sm'?: number
    'xl'?: number
}

interface GridLayout {
    columnCount: number
    gap: number
}

interface VirtualGridProps<T> {
    className?: string
    columns: BreakpointColumns
    estimateRowSize: number
    gap?: number
    items: T[]
    renderItem: (item: T, index: number) => ReactNode
}

const GRID_COMPONENTS: GridComponents<GridLayout> = {
    Item: ({ children, context: _context, ...props }) => (
        <div {...props}>{children}</div>
    ),
    List: ({ children, context, style, ...props }) => (
        <div
            {...props}
            style={{
                ...style,
                display: 'grid',
                gap: context.gap,
                gridTemplateColumns: `repeat(${context.columnCount}, minmax(0, 1fr))`,
            }}>
            {children}
        </div>
    ),
}

export function VirtualGrid<T>({
    className,
    columns,
    estimateRowSize,
    gap = 12,
    items,
    renderItem,
}: VirtualGridProps<T>) {
    const columnCount = useColumns(columns)
    const scrollParent = useMemo(() => getScrollParent(), [])
    const layout = useMemo<GridLayout>(
        () => ({ columnCount, gap }),
        [columnCount, gap]
    )

    const [isMeasured, setIsMeasured] = useState(false)
    const reservedHeight = isMeasured
        ? undefined
        : Math.max(
              0,
              Math.ceil(items.length / columnCount) * estimateRowSize - gap
          )

    return (
        <VirtuosoGrid
            components={GRID_COMPONENTS}
            context={layout}
            data={items}
            increaseViewportBy={{
                bottom: estimateRowSize * 6,
                top: estimateRowSize * 10,
            }}
            initialItemCount={initialItemCount(items.length)}
            itemClassName="min-w-0"
            itemContent={(index, item) => renderItem(item, index)}
            listClassName="grid"
            overscan={{
                main: estimateRowSize * 8,
                reverse: estimateRowSize * 14,
            }}
            readyStateChanged={ready => {
                if (ready) setIsMeasured(true)
            }}
            style={{ minHeight: reservedHeight }}
            totalCount={items.length}
            {...(className === undefined ? {} : { className })}
            {...(scrollParent === undefined
                ? {}
                : { customScrollParent: scrollParent })}
        />
    )
}
