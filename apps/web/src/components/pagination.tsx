import { Pagination as HeroPagination } from '@heroui/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils.ts'

interface PaginationProps {
    page: number
    totalPages: number
    onChange: (page: number) => void
    className?: string
}

const NAV_BUTTON_CLASS =
    'flex h-9 w-9 items-center justify-center rounded-lg bg-pb-graymid border border-white/5 text-white/70 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40'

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
        <HeroPagination className={cn('py-8', className)}>
            <HeroPagination.Content className="flex items-center justify-center gap-1">
                <HeroPagination.Item>
                    <HeroPagination.Previous
                        aria-label="Previous page"
                        onPress={() => onChange(page - 1)}
                        isDisabled={page <= 1}
                        className={NAV_BUTTON_CLASS}
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </HeroPagination.Previous>
                </HeroPagination.Item>

                {pageItems(page, totalPages).map((item, idx) => (
                    <HeroPagination.Item key={item === 'ellipsis' ? `ellipsis-${idx}` : item}>
                        {item === 'ellipsis' ? (
                            <HeroPagination.Ellipsis className="flex h-9 w-9 items-center justify-center text-white/50" />
                        ) : (
                            <HeroPagination.Link
                                isActive={item === page}
                                onPress={() => onChange(item)}
                                className={cn(
                                    'h-9 w-9 rounded-lg text-sm font-bold transition-colors',
                                    item === page
                                        ? 'bg-brand-700 text-white'
                                        : 'bg-pb-graymid border border-white/5 text-white/70 hover:text-white',
                                )}
                            >
                                {item}
                            </HeroPagination.Link>
                        )}
                    </HeroPagination.Item>
                ))}

                <HeroPagination.Item>
                    <HeroPagination.Next
                        aria-label="Next page"
                        onPress={() => onChange(page + 1)}
                        isDisabled={page >= totalPages}
                        className={NAV_BUTTON_CLASS}
                    >
                        <ChevronRight className="w-4 h-4" />
                    </HeroPagination.Next>
                </HeroPagination.Item>
            </HeroPagination.Content>
        </HeroPagination>
    )
}
