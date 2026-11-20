import { Button, Spinner } from '@heroui/react'
import { cn } from '@/lib/utils.ts'

interface LoadMoreProps {
    hasMore?: boolean
    loading?: boolean
    onClick: () => void
    className?: string
}

export function LoadMore({ hasMore, loading, onClick, className }: LoadMoreProps) {
    if (!hasMore) return null

    return (
        <div className={cn('flex justify-center py-8', className)}>
            <Button
                variant="secondary"
                isPending={loading}
                onPress={onClick}
                className="h-11 gap-2 rounded-xl border border-white/5 bg-pb-graymid px-6 text-sm font-bold text-white/80 transition-colors data-[hovered=true]:border-brand-500/30 data-[hovered=true]:bg-pb-graymid data-[hovered=true]:text-white data-[pending=true]:opacity-50"
            >
                {({ isPending }) => (
                    <>
                        {isPending && <Spinner size="sm" color="current" />}
                        {isPending ? 'Loading…' : 'Load More'}
                    </>
                )}
            </Button>
        </div>
    )
}
