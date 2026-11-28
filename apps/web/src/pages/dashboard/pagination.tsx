import { Pagination as HeroPagination } from '@heroui/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { cn } from '@/lib/cn.ts'

interface PaginationProps {
    className?: string
    onChange: (page: number) => void
    page: number
    totalPages: number
}

const NAV_BUTTON_CLASS =
    'flex h-9 w-9 items-center justify-center rounded-lg bg-pb-graymid border border-white/5 text-white/70 transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40'

export function Pagination({
    className,
    onChange,
    page,
    totalPages,
}: PaginationProps) {
    if (totalPages <= 1) return null

    return (
        <HeroPagination className={cn('py-8', className)}>
            <HeroPagination.Content className="flex items-center justify-center gap-1">
                <HeroPagination.Item>
                    <HeroPagination.Previous
                        aria-label="Previous page"
                        className={NAV_BUTTON_CLASS}
                        isDisabled={page <= 1}
                        onPress={() => {
                            onChange(page - 1)
                        }}>
                        <ChevronLeft className="w-4 h-4" />
                    </HeroPagination.Previous>
                </HeroPagination.Item>

                {pageItems(page, totalPages).map((item, idx) => (
                    <HeroPagination.Item
                        key={item === 'ellipsis' ? `ellipsis-${idx}` : item}>
                        {item === 'ellipsis' ? (
                            <HeroPagination.Ellipsis className="flex h-9 w-9 items-center justify-center text-white/50" />
                        ) : (
                            <HeroPagination.Link
                                className={cn(
                                    'h-9 w-9 rounded-lg text-sm font-bold transition-colors',
                                    item === page
                                        ? 'bg-brand-700 text-white'
                                        : 'bg-pb-graymid border border-white/5 text-white/70 hover:text-white'
                                )}
                                isActive={item === page}
                                onPress={() => {
                                    onChange(item)
                                }}>
                                {item}
                            </HeroPagination.Link>
                        )}
                    </HeroPagination.Item>
                ))}

                <HeroPagination.Item>
                    <HeroPagination.Next
                        aria-label="Next page"
                        className={NAV_BUTTON_CLASS}
                        isDisabled={page >= totalPages}
                        onPress={() => {
                            onChange(page + 1)
                        }}>
                        <ChevronRight className="w-4 h-4" />
                    </HeroPagination.Next>
                </HeroPagination.Item>
            </HeroPagination.Content>
        </HeroPagination>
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
