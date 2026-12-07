import { cn } from 'cn'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button.tsx'
import {
    PaginationContent,
    PaginationEllipsis,
    PaginationItem,
    Pagination as PaginationNav,
} from '@/components/ui/pagination.tsx'

interface PaginationProps {
    className?: string
    onChange: (page: number) => void
    page: number
    totalPages: number
}

const NAV_BUTTON_CLASS =
    'flex h-9 w-9 items-center justify-center rounded-lg bg-pb-graymid border border-white/5 text-white/70 transition-colors hover:bg-pb-graymid hover:text-white disabled:cursor-not-allowed disabled:opacity-40'

export function Pagination({
    className,
    onChange,
    page,
    totalPages,
}: PaginationProps) {
    if (totalPages <= 1) return null

    return (
        <PaginationNav className={cn('py-8', className)}>
            <PaginationContent className="gap-1">
                <PaginationItem>
                    <Button
                        aria-label="Previous page"
                        className={NAV_BUTTON_CLASS}
                        disabled={page <= 1}
                        onClick={() => {
                            onChange(page - 1)
                        }}
                        type="button">
                        <ChevronLeft className="w-4 h-4" />
                    </Button>
                </PaginationItem>

                {pageItems(page, totalPages).map((item, idx) => (
                    <PaginationItem
                        key={item === 'ellipsis' ? `ellipsis-${idx}` : item}>
                        {item === 'ellipsis' ? (
                            <PaginationEllipsis className="h-9 w-9 text-white/50" />
                        ) : (
                            <Button
                                aria-current={
                                    item === page ? 'page' : undefined
                                }
                                className={cn(
                                    'h-9 w-9 rounded-lg text-sm font-bold transition-colors',
                                    item === page
                                        ? 'bg-brand-700 text-white hover:bg-brand-700'
                                        : 'bg-pb-graymid border border-white/5 text-white/70 hover:bg-pb-graymid hover:text-white'
                                )}
                                onClick={() => {
                                    onChange(item)
                                }}
                                type="button">
                                {item}
                            </Button>
                        )}
                    </PaginationItem>
                ))}

                <PaginationItem>
                    <Button
                        aria-label="Next page"
                        className={NAV_BUTTON_CLASS}
                        disabled={page >= totalPages}
                        onClick={() => {
                            onChange(page + 1)
                        }}
                        type="button">
                        <ChevronRight className="w-4 h-4" />
                    </Button>
                </PaginationItem>
            </PaginationContent>
        </PaginationNav>
    )
}

function pageItems(page: number, total: number): ('ellipsis' | number)[] {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

    const items: ('ellipsis' | number)[] = [1]
    const start = Math.max(2, page - 1)
    const end = Math.min(total - 1, page + 1)

    if (start > 2) items.push('ellipsis')
    for (let i = start; i <= end; i++) items.push(i)
    if (end < total - 1) items.push('ellipsis')
    items.push(total)

    return items
}
