import { LoaderCircle } from 'lucide-react'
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
            <button
                type="button"
                onClick={onClick}
                disabled={loading}
                className="flex items-center gap-2 rounded-xl bg-pb-graymid border border-white/5 px-6 h-11 text-sm font-bold text-white/80 transition-colors hover:text-white hover:border-brand-500/30 disabled:opacity-50"
            >
                {loading ? <LoaderCircle className="w-4 h-4 animate-spin" /> : null}
                {loading ? 'Loading…' : 'Load More'}
            </button>
        </div>
    )
}
