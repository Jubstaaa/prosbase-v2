import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface PaginationProps {
    page: number
    totalPages: number
    onChange: (page: number) => void
    className?: string
}

function pageItems(page: number, total: number): Array<number | 'ellipsis'> {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

    const items: Array<number | 'ellipsis'> = [1]
    const start = Math.max(2, page - 1)
    const end = Math.min(total - 1, page + 1)

    if (start > 2) items.push('ellipsis')
    for (let i = start; i <= end; i++) items.push(i)
    if (end < total - 1) items.push('ellipsis')
    items.push(total)

    return items
}

export function Pagination({ page, totalPages, onChange, className }: PaginationProps) {
    if (totalPages <= 1) return null

    return (
        <div className={cn('flex items-center justify-center gap-1 py-8', className)}>
            <button
                type="button"
                onClick={() => onChange(page - 1)}
                disabled={page <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-pb-graymid border border-white/5 text-white/70 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
                <ChevronLeft className="w-4 h-4" />
            </button>

            {pageItems(page, totalPages).map((item, idx) =>
                item === 'ellipsis' ? (
                    <span key={`ellipsis-${idx}`} className="flex h-9 w-9 items-center justify-center text-white/50">
                        …
                    </span>
                ) : (
                    <button
                        key={item}
                        type="button"
                        onClick={() => onChange(item)}
                        className={cn(
                            'h-9 w-9 rounded-lg text-sm font-bold transition-colors',
                            item === page
                                ? 'bg-brand-700 text-white'
                                : 'bg-pb-graymid border border-white/5 text-white/70 hover:text-white',
                        )}
                    >
                        {item}
                    </button>
                ),
            )}

            <button
                type="button"
                onClick={() => onChange(page + 1)}
                disabled={page >= totalPages}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-pb-graymid border border-white/5 text-white/70 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
                <ChevronRight className="w-4 h-4" />
            </button>
        </div>
    )
}
