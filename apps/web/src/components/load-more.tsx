import { Button, Spinner } from '@heroui/react'
import { cn } from '@/lib/cn.ts'

interface LoadMoreProps {
    hasMore?: boolean
    loading?: boolean
    /** The last next-page fetch failed; the button then retries it. */
    failed?: boolean
    onClick: () => void
    className?: string
}

export function LoadMore({ hasMore, loading, failed, onClick, className }: LoadMoreProps) {
    if (!hasMore) return null

    return (
        <div className={cn('flex flex-col items-center gap-2 py-8', className)}>
            {failed && !loading && (
                <p role="alert" className="text-sm text-white/60">
                    Could not load more. Please try again.
                </p>
            )}
            <Button
                variant="secondary"
                isPending={loading}
                onPress={onClick}
                className="h-11 gap-2 rounded-xl border border-white/5 bg-pb-graymid px-6 text-sm font-bold text-white/80 transition-colors data-[hovered=true]:border-brand-500/30 data-[hovered=true]:bg-pb-graymid data-[hovered=true]:text-white data-[pending=true]:opacity-50"
            >
                {({ isPending }) => (
                    <>
                        {isPending && <Spinner size="sm" color="current" />}
                        {isPending ? 'Loading…' : failed ? 'Retry' : 'Load More'}
                    </>
                )}
            </Button>
        </div>
    )
}
