import { cn } from 'cn'

import { Button } from '@/components/ui/button.tsx'
import { Spinner } from '@/components/ui/spinner.tsx'

interface LoadMoreProps {
    className?: string

    failed?: boolean
    hasMore?: boolean
    loading?: boolean
    onClick: () => void
}

export function LoadMore({
    className,
    failed,
    hasMore,
    loading = false,
    onClick,
}: LoadMoreProps) {
    if (!hasMore) return null

    return (
        <div className={cn('flex flex-col items-center gap-2 py-8', className)}>
            {failed && !loading && (
                <p className="text-sm text-white/60" role="alert">
                    Could not load more. Please try again.
                </p>
            )}
            <Button
                className="h-11 gap-2 rounded-xl border border-white/5 bg-pb-graymid px-6 text-sm font-bold text-white/80 transition-colors hover:border-brand-500/30 hover:bg-pb-graymid hover:text-white"
                disabled={loading}
                onClick={onClick}
                type="button"
                variant="secondary">
                {loading && <Spinner />}
                {loading ? 'Loading…' : failed ? 'Retry' : 'Load More'}
            </Button>
        </div>
    )
}
